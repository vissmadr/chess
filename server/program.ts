import type { DatabaseSync } from "node:sqlite";
import { passes, programMix, programTopics } from "../src/program.ts";
import type { ProgramSetup } from "../src/program.ts";
import { puzzleLine } from "../src/puzzle-line.ts";
import type { Puzzle } from "../src/puzzles.ts";
import { periodBounds } from "./stats.ts";
import { puzzleQuery, readPuzzle, searchPuzzles, type PuzzleLookup } from "./puzzles.ts";

export class ProgramError extends Error {}

function selectSet(db: DatabaseSync, catalog: DatabaseSync, setup: ProgramSetup) {
  const known = db.prepare("SELECT 1 FROM reviews WHERE puzzle = ?");
  const selected = new Set<string>();
  const set: { puzzle: Puzzle; topic: string; order: number }[] = [];

  function select(tags: readonly string[], side: string, count: number) {
    const query = puzzleQuery(setup, [...tags, side]);

    const fresh: Puzzle[] = [];
    const repeated: Puzzle[] = [];
    do {
      const page = searchPuzzles(catalog, query);
      for (const puzzle of page.puzzles) {
        if (selected.has(puzzle.id)) continue;
        const pool = known.get(puzzle.id) ? repeated : fresh;
        if (pool.length >= count) continue;
        try {
          const [start] = puzzleLine(puzzle);
          if (start.position.turn !== side) throw new Error("Incorrect solver color in the puzzle index.");
        } catch (error) {
          console.warn("Skipping unplayable puzzle", puzzle.id, error);
          continue;
        }
        pool.push(puzzle);
        if (fresh.length === count) break;
      }
      query.cursor = page.cursor;
    } while (query.cursor && fresh.length < count);
    return fresh.concat(repeated).slice(0, count);
  }

  for (const source of programMix(setup)) {
    // Alternate the extra position for odd quotas to balance the whole set.
    const white = Math.round((set.length + source.count) / 2) - Math.round(set.length / 2);
    for (const side of ["white", "black"]) {
      const count = side === "white" ? white : source.count - white;
      if (!count) continue;
      const puzzles = select(source.tags, side, count);
      if (puzzles.length < count) {
        const color = side === "white" ? "White" : "Black";
        throw new ProgramError(`${source.name} as ${color} has ${puzzles.length} of ${count} puzzles. Widen the filters or shrink the set.`);
      }
      // Spread each source and color through the set, with some variation in the order.
      for (const [index, puzzle] of puzzles.entries()) {
        selected.add(puzzle.id);
        set.push({ puzzle, topic: source.name, order: (index + Math.random()) / count });
      }
    }
  }
  return set.sort((a, b) => a.order - b.order);
}

export function startProgram(db: DatabaseSync, catalog: DatabaseSync, setup: ProgramSetup) {
  if (db.prepare("SELECT 1 FROM programs WHERE ended IS NULL").get()) {
    throw new ProgramError("A program is already running. Reopen Programs to resume it.");
  }
  const puzzles = selectSet(db, catalog, setup);
  db.exec("BEGIN IMMEDIATE");
  try {
    const { size, daily, repertoire, min, max, unrestricted } = setup;
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO programs(started, size, daily, repertoire, min, max, unrestricted)
      VALUES (unixepoch(), ?, ?, ?, ?, ?, ?)
    `).run(size, daily, repertoire, min, max, unrestricted);
    const insert = db.prepare("INSERT INTO program_puzzles VALUES (?, ?, ?, ?, ?)");
    for (const [slot, { puzzle, topic }] of puzzles.entries()) {
      insert.run(lastInsertRowid, slot, puzzle.id, puzzle.rating, topic);
    }
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

export function endProgram(db: DatabaseSync, id: number) {
  db.prepare("UPDATE programs SET ended = unixepoch() WHERE id = ? AND ended IS NULL").run(id);
}

function nextPuzzle(db: DatabaseSync, lookup: PuzzleLookup, program: number, step: number, size: number) {
  const item = db.prepare(`
    SELECT q.puzzle AS id, q.rating, l.fen, l.moves, a.elapsed_ms, a.hinted, a.mistaken
    FROM program_puzzles q LEFT JOIN program_lines l USING (program, slot)
    LEFT JOIN puzzle_attempts a ON a.program = q.program AND a.step = ?
    WHERE q.program = ? AND q.slot = ?
  `).get(step, program, step % size);
  if (!item || typeof item.id !== "string") throw new Error("Missing program puzzle.");
  const { id, rating } = item;
  const progress = { elapsedMs: item.elapsed_ms ?? 0, hinted: !!item.hinted, mistaken: !!item.mistaken };
  const line = item.fen === null ? lookup(id) : item;
  if (line) {
    try {
      const puzzle = readPuzzle({ id, rating, fen: line.fen, moves: line.moves });
      puzzleLine(puzzle);
      return { ...progress, puzzle };
    } catch (error) {
      console.warn("Unplayable program puzzle", id, error);
    }
  }
  return { ...progress, missing: id };
}

export function readProgram(db: DatabaseSync, lookup: PuzzleLookup, now = new Date()) {
  const row = db.prepare("SELECT * FROM programs ORDER BY id DESC LIMIT 1").get();
  if (!row) return null;
  if (typeof row.id !== "number" || typeof row.size !== "number" || typeof row.done !== "number") {
    throw new Error("Invalid saved program.");
  }
  if (row.ended !== null && row.done !== row.size * passes) return null;
  const topics = db.prepare(`
    SELECT topic AS name, count(*) AS count FROM program_puzzles WHERE program = ?
    GROUP BY topic ORDER BY count DESC, topic
  `).all(row.id);
  for (const name of programTopics) {
    if (!topics.some(topic => topic.name === name)) topics.push({ name, count: 0 });
  }
  const rounds = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM puzzle_attempts WHERE program = ?
    GROUP BY CAST(step / ? AS INTEGER) ORDER BY min(step)
  `).all(row.id, row.size);
  const { from, to } = periodBounds("Today", now);
  const today = db.prepare(`
    SELECT count(*) AS count FROM puzzle_attempts
    WHERE program = ? AND finished_at >= ? AND finished_at < ?
  `).get(row.id, from, to)?.count;
  const next = row.ended === null ? nextPuzzle(db, lookup, row.id, row.done, row.size) : null;
  return { ...row, today, topics, rounds, next };
}
