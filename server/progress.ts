import { DatabaseSync } from "node:sqlite";
import { drills } from "../src/drills.ts";
import type { Period, Result } from "../src/progress.ts";
import { ratingLimits } from "../src/puzzles.ts";

function count(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isResult(value: unknown): value is Result {
  if (!value || typeof value !== "object" || !("kind" in value)
    || !("id" in value) || typeof value.id !== "string" || !/^[0-9a-f-]{36}$/.test(value.id)
    || !("side" in value) || (value.side !== "white" && value.side !== "black")) return false;

  if (value.kind === "drill") {
    const drill = "name" in value && drills.find(item => item.name === value.name);
    return !!drill && "position" in value && count(value.position) && !!drill.positions[value.position]
      && "complete" in value && typeof value.complete === "boolean";
  }
  if (!("elapsedMs" in value) || !count(value.elapsedMs)) return false;
  if (value.kind === "coordinates") {
    return value.elapsedMs > 0 && "correct" in value && count(value.correct)
      && "missed" in value && count(value.missed) && value.correct + value.missed > 0;
  }
  return value.kind === "puzzle"
    && "puzzleId" in value && typeof value.puzzleId === "string" && /^[a-zA-Z0-9]{1,16}$/.test(value.puzzleId)
    && "rating" in value && count(value.rating) && value.rating >= ratingLimits.min && value.rating <= ratingLimits.max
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
    if (version === 1) return db;
    if (version !== 0) throw new Error("Unsupported progress database version.");
    db.exec(`
      BEGIN IMMEDIATE;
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
      PRAGMA user_version = 1;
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
  if (previous?.today && clean) return;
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
    db.prepare("INSERT INTO drill_attempts VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING")
      .run(id, at, result.name, result.position, side, Number(result.complete));
    return;
  }

  const { puzzleId, rating, elapsedMs, hinted, mistaken, solved } = result;
  db.exec("BEGIN IMMEDIATE");
  try {
    const insert = db.prepare(`
      INSERT INTO puzzle_attempts VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, EXISTS(SELECT 1 FROM reviews WHERE puzzle = ?))
      ON CONFLICT(id) DO NOTHING
    `).run(id, at, puzzleId, side, rating, elapsedMs, Number(hinted), Number(mistaken), Number(solved), puzzleId);
    if (insert.changes) {
      schedule(db, puzzleId, !hinted && !mistaken, at);
    } else {
      db.prepare(`
        UPDATE puzzle_attempts SET elapsed_ms = max(elapsed_ms, ?), hinted = max(hinted, ?),
          mistaken = max(mistaken, ?), solved = ?
        WHERE id = ? AND puzzle = ? AND solved = 0
      `).run(elapsedMs, Number(hinted), Number(mistaken), Number(solved), id, puzzleId);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function readStats(db: DatabaseSync, period: Period, now = new Date()) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  if (period === "7 days") start.setDate(start.getDate() - 6);
  const from = period === "All time" ? 0 : start.getTime() / 1000;
  const puzzles = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS clean,
      count(*) FILTER (WHERE solved AND NOT clean) AS assisted, count(*) FILTER (WHERE repeated) AS repeats,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM (SELECT *, solved AND NOT hinted AND NOT mistaken AS clean FROM puzzle_attempts WHERE at >= ?)
  `).get(from);
  const drills = db.prepare(`
    SELECT name, count(*) AS attempts, sum(complete) AS complete
    FROM drill_attempts WHERE at >= ? GROUP BY name ORDER BY name
  `).all(from);
  const coordinates = db.prepare(`
    SELECT side, sum(correct) AS correct, sum(missed) AS missed, sum(elapsed_ms) AS elapsedMs,
      coalesce(max(60000.0 * correct / elapsed_ms) FILTER (WHERE elapsed_ms >= 30000), 0) AS best
    FROM coordinates WHERE at >= ? GROUP BY side
  `).all(from);
  return { puzzles, drills, coordinates };
}
