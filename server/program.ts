import type { DatabaseSync } from "node:sqlite";
import { passes, programMix } from "../src/program.ts";
import type { ProgramSetup } from "../src/program.ts";
import { puzzleLine } from "../src/puzzle-line.ts";
import type { Puzzle } from "../src/puzzles.ts";
import { periodBounds } from "./progress.ts";
import { readPuzzle, readQuery, searchPuzzles } from "./puzzles.ts";

export class ProgramError extends Error {}

function selectSet(db: DatabaseSync, catalog: DatabaseSync, setup: ProgramSetup) {
  const known = db.prepare("SELECT 1 FROM reviews WHERE puzzle = ?");
  const selected = new Set<string>();
  const set: { puzzle: Puzzle; topic: string; order: number }[] = [];

  function select(tag: string, side: string, count: number) {
    const params = new URLSearchParams({
      min: String(setup.min), max: String(setup.max), popular: String(setup.popular),
    });
    if (tag === "rookEndgame" || tag === "pawnEndgame") params.append("tag", "endgame");
    params.append("tag", tag);
    params.append("tag", side);
    const query = readQuery(params);
    if (!query) throw new Error("Invalid program filters.");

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
          if (start?.position.turn !== side) throw new Error("Incorrect solver color in the puzzle index.");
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
      const puzzles = select(source.tag, side, count);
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
    throw new ProgramError("A program is already running. Reopen Woodpecker to resume it.");
  }
  const puzzles = selectSet(db, catalog, setup);
  db.exec("BEGIN IMMEDIATE");
  try {
    const { size, daily, opening, ending, min, max, popular } = setup;
    const { lastInsertRowid } = db.prepare(`
      INSERT INTO programs(started, size, daily, opening, ending, min, max, popular)
      VALUES (unixepoch(), ?, ?, ?, ?, ?, ?, ?)
    `).run(size, daily, opening, ending, min, max, Number(popular));
    const insert = db.prepare("INSERT INTO program_puzzles VALUES (?, ?, ?, ?, ?, ?, ?)");
    for (const [slot, { puzzle, topic }] of puzzles.entries()) {
      insert.run(lastInsertRowid, slot, puzzle.id, puzzle.rating, puzzle.fen, puzzle.moves, topic);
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

export function readProgram(db: DatabaseSync, now = new Date()) {
  const row = db.prepare("SELECT * FROM programs ORDER BY id DESC LIMIT 1").get();
  if (!row) return null;
  if (typeof row.id !== "number" || typeof row.size !== "number" || typeof row.done !== "number") {
    throw new Error("Invalid saved program.");
  }
  if (row.ended !== null && row.done !== row.size * passes) return null;
  const rounds = db.prepare(`
    SELECT count(*) AS solved, count(*) FILTER (WHERE clean) AS clean,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM (SELECT step, elapsed_ms, NOT hinted AND NOT mistaken AS clean
          FROM puzzle_attempts WHERE program = ? AND solved)
    GROUP BY CAST(step / ? AS INTEGER) ORDER BY min(step)
  `).all(row.id, row.size);
  const { from, to } = periodBounds("Today", now);
  const today = db.prepare(`
    SELECT count(*) AS count FROM puzzle_attempts
    WHERE program = ? AND solved AND at >= ? AND at < ?
  `).get(row.id, from, to)?.count;
  let next = null;
  if (row.ended === null) {
    const item = db.prepare(`
      SELECT q.puzzle AS id, q.rating, q.fen, q.moves, a.elapsed_ms, a.hinted, a.mistaken
      FROM program_puzzles q LEFT JOIN puzzle_attempts a ON a.program = q.program AND a.step = ?
      WHERE q.program = ? AND q.slot = ? % ?
    `).get(row.done, row.id, row.done, row.size);
    if (!item) throw new Error("Missing program puzzle.");
    next = { puzzle: readPuzzle(item), elapsedMs: item.elapsed_ms ?? 0, hinted: !!item.hinted, mistaken: !!item.mistaken };
  }
  return { ...row, popular: !!row.popular, today, rounds, next };
}
