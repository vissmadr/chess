import { DatabaseSync } from "node:sqlite";
import { passes } from "../src/program.ts";
import { drills } from "../src/endgames/catalog.ts";
import { isCount, isPuzzleProgress, isResultId } from "../src/progress.ts";
import type { Result } from "../src/progress.ts";
import { isPuzzleId, ratingLimits } from "../src/puzzles.ts";

// Existing profiles store the names used before the Endgames catalog.
const previousDrills = new Set([
  "Queen", "Rook", "Two rooks", "Two bishops", "Bishop and knight", "King and pawn · Key squares",
  "Defend with opposition", "Catch the pawn", "Pawn races", "Lucena", "Philidor", "Rook against a pawn",
  "Bishop and rook pawn", "Wrong bishop and rook pawn",
]);

export function isResult(value: unknown): value is Result {
  if (!value || typeof value !== "object" || !("kind" in value)
    || !("id" in value) || !isResultId(value.id)
    || !("side" in value) || (value.side !== "white" && value.side !== "black")) return false;

  if (value.kind === "repertoire") return true;
  if (value.kind === "drill") {
    if (!("name" in value) || typeof value.name !== "string" || "complete" in value) return false;
    const topic = drills.find(item => item.name === value.name);
    const count = topic?.positions.length ?? (previousDrills.has(value.name) ? 5 : 0);
    return "position" in value && isCount(value.position) && value.position < count;
  }
  if (value.kind === "coordinates") {
    return "elapsedMs" in value && isCount(value.elapsedMs) && value.elapsedMs > 0
      && "correct" in value && isCount(value.correct)
      && "missed" in value && isCount(value.missed) && value.correct + value.missed > 0;
  }
  return value.kind === "puzzle"
    && (!("program" in value) || (!!value.program && typeof value.program === "object"
      && "id" in value.program && isCount(value.program.id) && value.program.id > 0
      && "step" in value.program && isCount(value.program.step)))
    && "puzzleId" in value && isPuzzleId(value.puzzleId)
    && "rating" in value && isCount(value.rating) && value.rating >= ratingLimits.min && value.rating <= ratingLimits.max
    && isPuzzleProgress(value)
    && "solved" in value && typeof value.solved === "boolean"
    && (value.solved || value.hinted || value.mistaken);
}

export function openProgress() {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE programs (
      id INTEGER PRIMARY KEY CHECK(id > 0), started INTEGER NOT NULL, ended INTEGER, done INTEGER NOT NULL DEFAULT 0,
      size INTEGER NOT NULL, daily INTEGER NOT NULL, repertoire INTEGER NOT NULL,
      min INTEGER NOT NULL, max INTEGER NOT NULL, unrestricted INTEGER NOT NULL
    ) STRICT;
    CREATE UNIQUE INDEX active_program ON programs(1) WHERE ended IS NULL;
    CREATE TABLE program_puzzles (
      program INTEGER NOT NULL REFERENCES programs, slot INTEGER NOT NULL CHECK(slot >= 0), puzzle TEXT NOT NULL,
      rating INTEGER NOT NULL, topic TEXT NOT NULL,
      PRIMARY KEY (program, slot), UNIQUE (program, puzzle)
    ) STRICT;
    -- Only for active positions from older profiles that the catalog cannot reproduce.
    CREATE TABLE program_lines (
      program INTEGER NOT NULL, slot INTEGER NOT NULL, fen TEXT NOT NULL, moves TEXT NOT NULL,
      PRIMARY KEY (program, slot), FOREIGN KEY (program, slot) REFERENCES program_puzzles
    ) STRICT;
    CREATE TRIGGER clear_program_lines AFTER UPDATE OF ended ON programs WHEN NEW.ended IS NOT NULL
    BEGIN
      DELETE FROM program_lines WHERE program = NEW.id;
    END;
    CREATE TABLE puzzle_attempts (
      id TEXT PRIMARY KEY, at INTEGER NOT NULL, puzzle TEXT NOT NULL, side TEXT NOT NULL,
      rating INTEGER NOT NULL, elapsed_ms INTEGER NOT NULL, hinted INTEGER NOT NULL CHECK(hinted IN (0, 1)),
      mistaken INTEGER NOT NULL CHECK(mistaken IN (0, 1)), repeated INTEGER NOT NULL CHECK(repeated IN (0, 1)),
      program INTEGER REFERENCES programs, step INTEGER, finished_at INTEGER,
      clean INTEGER AS (finished_at IS NOT NULL AND NOT hinted AND NOT mistaken),
      CHECK((program IS NULL) = (step IS NULL)), UNIQUE(program, step)
    ) STRICT;
    CREATE INDEX puzzle_time ON puzzle_attempts(at);
    CREATE TABLE reviews (
      puzzle TEXT PRIMARY KEY, day TEXT NOT NULL, streak INTEGER NOT NULL CHECK(streak >= 0), due TEXT NOT NULL,
      CHECK(date(day) IS day AND date(due) IS due)
    ) STRICT;
    CREATE INDEX review_schedule ON reviews(due);
    CREATE TABLE drill_attempts (
      id TEXT PRIMARY KEY, at INTEGER NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
      side TEXT NOT NULL, complete INTEGER NOT NULL CHECK(complete IN (0, 1))
    ) STRICT;
    CREATE INDEX drill_time ON drill_attempts(at);
    -- Older profiles also contain failed attempts.
    CREATE VIEW completed_drills AS SELECT at FROM drill_attempts WHERE complete = 1;
    CREATE TABLE coordinates (
      id TEXT PRIMARY KEY, at INTEGER NOT NULL, side TEXT NOT NULL,
      elapsed_ms INTEGER NOT NULL, correct INTEGER NOT NULL, missed INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX coordinate_time ON coordinates(at);
    CREATE TABLE repertoire_lines (
      id TEXT PRIMARY KEY, at INTEGER NOT NULL, side TEXT NOT NULL
    ) STRICT;
    CREATE INDEX repertoire_time ON repertoire_lines(at);
  `);
  return db;
}

function schedule(db: DatabaseSync, puzzle: string, clean: boolean, at: number) {
  const previous = db.prepare(`
    SELECT streak, day = date(?, 'unixepoch', 'localtime') AS today FROM reviews WHERE puzzle = ?
  `).get(at, puzzle);
  // Same-day practice can flag a miss, but cannot advance a review or erase a miss.
  if (previous?.today && (clean || previous.streak === 0)) return;
  const streak = clean ? Number(previous?.streak ?? 0) + 1 : 0;
  const days = [1, 3, 7, 14, 30][streak] ?? 90;
  db.prepare(`
    INSERT INTO reviews VALUES (?, date(?, 'unixepoch', 'localtime'), ?, date(?, 'unixepoch', 'localtime', ?))
    ON CONFLICT(puzzle) DO UPDATE SET day = excluded.day, streak = excluded.streak, due = excluded.due
  `).run(puzzle, at, streak, at, '+' + days + ' days');
}

export function saveResult(db: DatabaseSync, result: Result, at = Math.floor(Date.now() / 1000)) {
  const { id, side } = result;
  if (result.kind === "repertoire") {
    db.prepare("INSERT INTO repertoire_lines VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING").run(id, at, side);
    return;
  }
  if (result.kind === "coordinates") {
    db.prepare("INSERT INTO coordinates VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING")
      .run(id, at, side, result.elapsedMs, result.correct, result.missed);
    return;
  }
  if (result.kind === "drill") {
    db.prepare("INSERT INTO drill_attempts VALUES (?, ?, ?, ?, ?, 1) ON CONFLICT(id) DO NOTHING")
      .run(id, at, result.name, result.position, side);
    return;
  }

  const { puzzleId, rating, elapsedMs, hinted, mistaken, solved, program } = result;
  db.exec("BEGIN IMMEDIATE");
  try {
    let attempt = id;
    if (program) {
      const current = db.prepare(`
        SELECT p.done, p.ended, a.id FROM programs p
        JOIN program_puzzles q ON q.program = p.id AND q.slot = ? % p.size
        LEFT JOIN puzzle_attempts a ON a.program = p.id AND a.step = ?
        WHERE p.id = ? AND q.puzzle = ? AND q.rating = ?
      `).get(program.step, program.step, program.id, puzzleId, rating);
      if (!current || Number(current.done) < program.step) throw new Error("Unexpected program puzzle.");
      // A repeated request or a stale tab must never count a step twice.
      if (current.ended !== null || current.done !== program.step) {
        db.exec("ROLLBACK");
        return;
      }
      if (typeof current.id === "string") attempt = current.id;
    }
    const insert = db.prepare(`
      INSERT INTO puzzle_attempts (id, at, puzzle, side, rating, elapsed_ms, hinted, mistaken, finished_at, repeated, program, step)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, EXISTS(SELECT 1 FROM reviews WHERE puzzle = ?), ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(attempt, at, puzzleId, side, rating, elapsedMs, Number(hinted), Number(mistaken), solved ? at : null,
      puzzleId, program?.id ?? null, program?.step ?? null);
    if (insert.changes) {
      schedule(db, puzzleId, !hinted && !mistaken, at);
    } else {
      const update = db.prepare(`
        UPDATE puzzle_attempts SET elapsed_ms = max(elapsed_ms, ?), hinted = max(hinted, ?),
          mistaken = max(mistaken, ?), finished_at = ?
        WHERE id = ? AND puzzle = ? AND program IS ? AND step IS ? AND finished_at IS NULL
      `).run(elapsedMs, Number(hinted), Number(mistaken), solved ? at : null,
        attempt, puzzleId, program?.id ?? null, program?.step ?? null);
      if (program && !update.changes) throw new Error("Conflicting program attempt.");
      // Only a hint or mistake can create a pending attempt, even if a different tab solves it.
      if (update.changes && solved) schedule(db, puzzleId, false, at);
    }
    if (program && solved) {
      db.prepare(`
        UPDATE programs SET done = done + 1, ended = CASE WHEN done + 1 = size * ? THEN ? END WHERE id = ?
      `).run(passes, at, program.id);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
