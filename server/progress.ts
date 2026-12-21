import { DatabaseSync } from "node:sqlite";
import { passes } from "../src/program.ts";
import { drills } from "../src/drills.ts";
import { isCount, isPuzzleProgress, isResultId, maxChartBars } from "../src/progress.ts";
import type { Period, Result } from "../src/progress.ts";
import { isPuzzleId, ratingLimits } from "../src/puzzles.ts";

export function isResult(value: unknown): value is Result {
  if (!value || typeof value !== "object" || !("kind" in value)
    || !("id" in value) || !isResultId(value.id)
    || !("side" in value) || (value.side !== "white" && value.side !== "black")) return false;

  if (value.kind === "repertoire") return true;
  if (value.kind === "drill") {
    const drill = "name" in value && drills.find(item => item.name === value.name);
    return !!drill && "position" in value && isCount(value.position) && !!drill.positions[value.position]
      && "complete" in value && typeof value.complete === "boolean";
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

export function openProgress(path: string) {
  const db = new DatabaseSync(path);
  try {
    db.exec("PRAGMA busy_timeout = 1000");
    const version = db.prepare("PRAGMA user_version").get()?.user_version;
    if (version === 4) return db;
    if (typeof version !== "number" || version < 0 || version > 3) throw new Error("Unsupported progress database version.");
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
    if (version < 2) db.exec(`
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
    `);
    // Older saves only have one timestamp. New misses keep their date even if finished later.
    if (version < 3) db.exec(`
      ALTER TABLE puzzle_attempts ADD COLUMN finished_at INTEGER;
      UPDATE puzzle_attempts SET finished_at = at WHERE solved;
      ALTER TABLE puzzle_attempts DROP COLUMN solved;
      ALTER TABLE puzzle_attempts ADD COLUMN clean INTEGER AS (finished_at IS NOT NULL AND NOT hinted AND NOT mistaken);
    `);
    db.exec(`
      CREATE TABLE repertoire_lines (
        id TEXT PRIMARY KEY, at INTEGER NOT NULL, side TEXT NOT NULL
      ) STRICT;
      CREATE INDEX repertoire_time ON repertoire_lines(at);
      PRAGMA user_version = 4;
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

function monthActivity(db: DatabaseSync, now: Date) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() / 1000;
  return db.prepare(`
    SELECT CAST(strftime('%d', at, 'unixepoch', 'localtime') AS INTEGER) AS day,
      sum(puzzles) AS puzzles, sum(clean) AS solved, sum(drills) AS drills,
      sum(repertoire) AS repertoire, sum(coordinates) AS coordinates
    FROM (
      SELECT at, 1 AS puzzles, clean, 0 AS drills, 0 AS repertoire, 0 AS coordinates FROM puzzle_attempts WHERE at >= :start AND at < :end
      UNION ALL SELECT at, 0, 0, 1, 0, 0 FROM drill_attempts WHERE complete = 1 AND at >= :start AND at < :end
      UNION ALL SELECT at, 0, 0, 0, 1, 0 FROM repertoire_lines WHERE at >= :start AND at < :end
      UNION ALL SELECT at, 0, 0, 0, 0, correct + missed FROM coordinates WHERE at >= :start AND at < :end
    ) GROUP BY day ORDER BY day
  `).all({ start: from, end: to });
}

function trainingChart(db: DatabaseSync, period: Period, now: Date) {
  if (period === "Calendar") return [];
  let { from, to } = periodBounds(period === "All time" ? "Today" : "7 days", now);
  if (period === "All time") {
    const bounds = db.prepare(`
      SELECT min(at) AS first, max(at) AS last FROM (
        SELECT min(at) AS at FROM puzzle_attempts
        UNION ALL SELECT max(at) FROM puzzle_attempts
        UNION ALL SELECT min(at) FROM drill_attempts WHERE complete = 1
        UNION ALL SELECT max(at) FROM drill_attempts WHERE complete = 1
        UNION ALL SELECT min(at) FROM repertoire_lines
        UNION ALL SELECT max(at) FROM repertoire_lines
      )
    `).get();
    const first = bounds?.first;
    const last = bounds?.last;
    if (typeof first === "number") from = periodBounds("Today", new Date(first * 1000)).from;
    if (typeof last === "number" && last >= to) to = periodBounds("Today", new Date(last * 1000)).to;
  }

  // Round the span for DST, then step by local dates so each boundary stays at midnight.
  const days = Math.round((to - from) / 86400);
  const daysPerBar = Math.ceil(days / maxChartBars[period]);
  const counts = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved,
      (SELECT count(*) FROM drill_attempts WHERE complete = 1 AND at >= :start AND at < :end) AS drills,
      (SELECT count(*) FROM repertoire_lines WHERE at >= :start AND at < :end) AS repertoire
    FROM puzzle_attempts WHERE at >= :start AND at < :end
  `);
  const bars = [];
  const date = new Date(from * 1000);
  while (from < to) {
    const next = Math.min(to, date.setDate(date.getDate() + daysPerBar) / 1000);
    bars.push({ from, to: next, ...counts.get({ start: from, end: next }) });
    from = next;
  }
  return bars;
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
  const chart = trainingChart(db, period, now);
  const puzzles = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved,
      count(*) FILTER (WHERE repeated) AS repeats,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM puzzle_attempts WHERE at >= ? AND at < ?
  `).get(from, to);
  const topics = db.prepare(`
    SELECT q.topic, count(*) AS attempts, count(*) FILTER (WHERE a.clean) AS solved,
      coalesce(round(avg(a.elapsed_ms) FILTER (WHERE a.clean)), 0) AS averageMs
    FROM puzzle_attempts a JOIN programs p ON p.id = a.program
    JOIN program_puzzles q ON q.program = a.program AND q.slot = a.step % p.size
    WHERE a.at >= ? AND a.at < ? GROUP BY q.topic ORDER BY attempts DESC, q.topic
  `).all(from, to);
  const completions = db.prepare(`
    SELECT (SELECT count(*) FROM drill_attempts WHERE complete = 1 AND at >= :start AND at < :end) AS drills,
      (SELECT count(*) FROM repertoire_lines WHERE at >= :start AND at < :end) AS repertoire
  `).get({ start: from, end: to });
  const coordinates = db.prepare(`
    SELECT side, sum(correct) AS correct, sum(missed) AS missed, sum(elapsed_ms) AS elapsedMs,
      coalesce(max(60000.0 * correct / elapsed_ms) FILTER (WHERE elapsed_ms >= 30000), 0) AS best
    FROM coordinates WHERE at >= ? AND at < ? GROUP BY side
  `).all(from, to);
  return { puzzles, topics, ...completions, coordinates, activity, chart };
}
