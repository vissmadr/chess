import { DatabaseSync } from "node:sqlite";
import { passes } from "../src/program.ts";
import { drills } from "../src/drills.ts";
import { isCount } from "../src/progress.ts";
import type { Period, Result } from "../src/progress.ts";
import { isPuzzleId, ratingLimits } from "../src/puzzles.ts";

export function isResult(value: unknown): value is Result {
  if (!value || typeof value !== "object" || !("kind" in value)
    || !("id" in value) || typeof value.id !== "string" || !/^[0-9a-f-]{36}$/.test(value.id)
    || !("side" in value) || (value.side !== "white" && value.side !== "black")) return false;

  if (value.kind === "drill") {
    const drill = "name" in value && drills.find(item => item.name === value.name);
    return !!drill && "position" in value && isCount(value.position) && !!drill.positions[value.position]
      && "complete" in value && typeof value.complete === "boolean";
  }
  if (!("elapsedMs" in value) || !isCount(value.elapsedMs)) return false;
  if (value.kind === "coordinates") {
    return value.elapsedMs > 0 && "correct" in value && isCount(value.correct)
      && "missed" in value && isCount(value.missed) && value.correct + value.missed > 0;
  }
  return value.kind === "puzzle"
    && (!("program" in value) || (!!value.program && typeof value.program === "object"
      && "id" in value.program && isCount(value.program.id) && value.program.id > 0
      && "step" in value.program && isCount(value.program.step)))
    && "puzzleId" in value && isPuzzleId(value.puzzleId)
    && "rating" in value && isCount(value.rating) && value.rating >= ratingLimits.min && value.rating <= ratingLimits.max
    && "hinted" in value && typeof value.hinted === "boolean"
    && "mistaken" in value && typeof value.mistaken === "boolean"
    && "solved" in value && typeof value.solved === "boolean"
    && (value.solved || value.hinted || value.mistaken);
}

export function openProgress(path: string) {
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout = 1000");
    const version = db.prepare("PRAGMA user_version").get()?.user_version;
    if (version === 2) return db;
    if (version !== 0 && version !== 1) throw new Error("Unsupported progress database version.");
    db.exec("BEGIN IMMEDIATE");
    if (version === 0) db.exec(`
      CREATE TABLE puzzle_attempts (
        id TEXT PRIMARY KEY, at INTEGER NOT NULL, puzzle TEXT NOT NULL, side TEXT NOT NULL,
        rating INTEGER NOT NULL, elapsed_ms INTEGER NOT NULL, hinted INTEGER NOT NULL,
        mistaken INTEGER NOT NULL, solved INTEGER NOT NULL, repeated INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX puzzle_time ON puzzle_attempts(at);
      CREATE TABLE reviews (
        puzzle TEXT PRIMARY KEY, day TEXT NOT NULL, streak INTEGER NOT NULL, due TEXT NOT NULL
      ) STRICT;
      CREATE INDEX review_schedule ON reviews(due);
      CREATE TABLE drill_attempts (
        id TEXT PRIMARY KEY, at INTEGER NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL,
        side TEXT NOT NULL, complete INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX drill_time ON drill_attempts(at);
      CREATE TABLE coordinates (
        id TEXT PRIMARY KEY, at INTEGER NOT NULL, side TEXT NOT NULL,
        elapsed_ms INTEGER NOT NULL, correct INTEGER NOT NULL, missed INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX coordinate_time ON coordinates(at);
    `);
    db.exec(`
      CREATE TABLE programs (
        id INTEGER PRIMARY KEY, started INTEGER NOT NULL, ended INTEGER, done INTEGER NOT NULL DEFAULT 0,
        size INTEGER NOT NULL, daily INTEGER NOT NULL, opening INTEGER NOT NULL, ending TEXT NOT NULL,
        min INTEGER NOT NULL, max INTEGER NOT NULL, popular INTEGER NOT NULL
      ) STRICT;
      CREATE UNIQUE INDEX active_program ON programs(1) WHERE ended IS NULL;
      CREATE TABLE program_puzzles (
        program INTEGER NOT NULL REFERENCES programs, slot INTEGER NOT NULL, puzzle TEXT NOT NULL,
        rating INTEGER NOT NULL, fen TEXT NOT NULL, moves TEXT NOT NULL, topic TEXT NOT NULL,
        PRIMARY KEY (program, slot), UNIQUE (program, puzzle)
      ) STRICT;
      ALTER TABLE puzzle_attempts ADD COLUMN program INTEGER REFERENCES programs;
      ALTER TABLE puzzle_attempts ADD COLUMN step INTEGER;
      CREATE UNIQUE INDEX program_attempt ON puzzle_attempts(program, step) WHERE program IS NOT NULL;
      PRAGMA user_version = 2;
      COMMIT;
    `);
    return db;
  } catch (error) {
    db.close();
    throw error;
  }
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
  if (result.kind === "coordinates") {
    db.prepare("INSERT INTO coordinates VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING")
      .run(id, at, side, result.elapsedMs, result.correct, result.missed);
    return;
  }
  if (result.kind === "drill") {
    if (!result.complete) return;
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
      INSERT INTO puzzle_attempts (id, at, puzzle, side, rating, elapsed_ms, hinted, mistaken, solved, repeated, program, step)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, EXISTS(SELECT 1 FROM reviews WHERE puzzle = ?), ?, ?)
      ON CONFLICT(id) DO NOTHING
    `).run(attempt, at, puzzleId, side, rating, elapsedMs, Number(hinted), Number(mistaken), Number(solved),
      puzzleId, program?.id ?? null, program?.step ?? null);
    if (insert.changes) {
      schedule(db, puzzleId, !hinted && !mistaken, at);
    } else {
      const update = db.prepare(`
        UPDATE puzzle_attempts SET elapsed_ms = max(elapsed_ms, ?), hinted = max(hinted, ?),
          mistaken = max(mistaken, ?), solved = ?, at = CASE WHEN ? THEN ? ELSE at END
        WHERE id = ? AND puzzle = ? AND program IS ? AND step IS ? AND solved = 0
      `).run(elapsedMs, Number(hinted), Number(mistaken), Number(solved), Number(solved), at,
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

function monthActivity(db: DatabaseSync, now: Date) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() / 1000;
  return db.prepare(`
    SELECT CAST(strftime('%d', at, 'unixepoch', 'localtime') AS INTEGER) AS day,
      sum(puzzles) AS puzzles, sum(drills) AS drills, sum(coordinates) AS coordinates
    FROM (
      SELECT at, 1 AS puzzles, 0 AS drills, 0 AS coordinates FROM puzzle_attempts WHERE at >= ? AND at < ?
      UNION ALL SELECT at, 0, 1, 0 FROM drill_attempts WHERE complete = 1 AND at >= ? AND at < ?
      UNION ALL SELECT at, 0, 0, correct + missed FROM coordinates WHERE at >= ? AND at < ?
    ) GROUP BY day ORDER BY day
  `).all(from, to, from, to, from, to);
}

export function periodBounds(period: Period, now: Date) {
  if (period === "All time") return { from: 0, to: Number.MAX_SAFE_INTEGER };
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const first = period === "7 days" ? day - 6 : day;
  return {
    from: new Date(year, month, first).getTime() / 1000,
    to: new Date(year, month, day + 1).getTime() / 1000,
  };
}

export function readStats(db: DatabaseSync, period: Period, now = new Date()) {
  const { from, to } = periodBounds(period, now);
  const activity = period === "Calendar" ? monthActivity(db, now) : [];
  const puzzles = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS clean,
      count(*) FILTER (WHERE solved AND NOT clean) AS assisted, count(*) FILTER (WHERE repeated) AS repeats,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM (SELECT *, solved AND NOT hinted AND NOT mistaken AS clean FROM puzzle_attempts WHERE at >= ? AND at < ?)
  `).get(from, to);
  const topics = db.prepare(`
    SELECT q.topic, count(*) AS attempts, count(*) FILTER (WHERE a.solved AND NOT a.hinted AND NOT a.mistaken) AS clean,
      coalesce(round(avg(a.elapsed_ms) FILTER (WHERE a.solved AND NOT a.hinted AND NOT a.mistaken)), 0) AS averageMs
    FROM puzzle_attempts a JOIN programs p ON p.id = a.program
    JOIN program_puzzles q ON q.program = a.program AND q.slot = a.step % p.size
    WHERE a.at >= ? AND a.at < ? GROUP BY q.topic ORDER BY attempts DESC, q.topic
  `).all(from, to);
  const drills = db.prepare(`
    SELECT name, count(*) AS complete FROM drill_attempts
    WHERE complete = 1 AND at >= ? AND at < ? GROUP BY name ORDER BY name
  `).all(from, to);
  const coordinates = db.prepare(`
    SELECT side, sum(correct) AS correct, sum(missed) AS missed, sum(elapsed_ms) AS elapsedMs,
      coalesce(max(60000.0 * correct / elapsed_ms) FILTER (WHERE elapsed_ms >= 30000), 0) AS best
    FROM coordinates WHERE at >= ? AND at < ? GROUP BY side
  `).all(from, to);
  return { puzzles, topics, drills, coordinates, activity };
}
