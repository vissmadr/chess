import { DatabaseSync, type StatementSync } from "node:sqlite";
import type { Filters, Puzzle } from "../src/puzzles.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { batchSize, groups, isCursor, isPuzzle, isPuzzleTag, personalOpening, ratingLimits } from "../src/puzzles.ts";

type Query = { min: number; max: number; match: string; cursor: string | null };

export function readQuery(params: URLSearchParams): Query | null {
  const min = Number(params.get("min") ?? ratingLimits.min);
  const max = Number(params.get("max") ?? ratingLimits.max);
  const selected = params.getAll("tag");
  const cursor = params.get("cursor");
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < ratingLimits.min || max > ratingLimits.max || min > max) return null;
  if (!selected.every(isPuzzleTag)) return null;
  if (cursor !== null && !isCursor(cursor)) return null;

  return puzzleQuery({ min, max }, selected, cursor);
}

export function puzzleQuery(
  { min, max }: Pick<Filters, "min" | "max">,
  selected: string[],
  cursor: string | null = null,
): Query {
  const terms = [];
  if (selected.includes(personalOpening)) terms.push(personalOpening);
  for (const group of groups) {
    const matches = group.tags.filter(tag => selected.includes(tag));
    if (matches.length) terms.push("(" + matches.join(" OR ") + ")");
  }
  // Merging many FTS posting lists costs more than checking ratings on the rows.
  // Reserve the band index for narrow ranges. SQL always checks the exact bounds.
  if (max - min < 1000) {
    const bands = [];
    for (let band = Math.floor(min / 100); band <= Math.floor(max / 100); band++) bands.push("r" + band);
    terms.push("(" + bands.join(" OR ") + ")");
  }
  return { min, max, match: terms.join(" AND "), cursor };
}

export function readPuzzle(row: Record<string, unknown>): Puzzle {
  if (!isPuzzle(row, ratingLimits)) throw new Error("Invalid puzzle data.");
  const { id, rating, fen, moves } = row;
  return { id, rating, fen, moves };
}

export type PuzzleLookup = (id: string) => Pick<Puzzle, "fen" | "moves"> | undefined;

// Reuse the indexed query when importing a program from an older profile.
export function withPuzzleLookup<T>(run: (lookup: PuzzleLookup) => T, path = "data/puzzles.sqlite") {
  let catalog: DatabaseSync | undefined;
  let find: StatementSync | null | undefined;
  function lookup(id: string) {
    if (find === null) return;
    try {
      if (!find) {
        catalog = new DatabaseSync(path, { readOnly: true });
        find = catalog.prepare("SELECT fen, moves FROM puzzles WHERE id = ?");
      }
      const row = find.get(id);
      if (!row) return;
      if (typeof row.fen === "string" && typeof row.moves === "string") return { fen: row.fen, moves: row.moves };
      console.warn("Invalid catalog line for puzzle", id);
    } catch (error) {
      console.warn("Puzzle lookup failed.", error);
      find = null;
    }
  }
  try {
    return run(lookup);
  } finally {
    catalog?.close();
  }
}

// Mix the row number and search seed with the MurmurHash3 finalizer so each
// puzzle keeps the same random draw across pages, retries and both passes.
function draw(position: number, seed: number) {
  let x = position + seed;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
}

function puzzlePass(position: unknown, popularity: unknown, seed: number) {
  if (typeof position !== "number" || typeof popularity !== "number" || popularity < -100 || popularity > 100) {
    throw new Error("Invalid puzzle draw data.");
  }
  // Scores cluster near 90. Keep the midpoint of the bonus near that score.
  const score = popularity / 100;
  const weight = score < 0
    ? 0.1 + 0.9 * (1 + score) ** 2
    : 1 + ((1 + score) ** 12 - 1) / (2 ** 12 - 1);
  return draw(position, seed) < weight / 2 ? 0 : 1;
}

export function searchPuzzles(db: DatabaseSync, query: Query, unseen = false) {
  const last = db.prepare("SELECT max(rowid) AS last FROM puzzles").get()?.last;
  if (typeof last !== "number") throw new Error("Missing practice puzzles.");

  const [origin, next, savedSeed, pass] = query.cursor?.split(".").map(Number) ?? [];
  const start = origin ?? 1 + Math.floor(Math.random() * last);
  const seed = savedSeed ?? Math.floor(Math.random() * 1_000_000_000);
  const exclude = unseen ? "AND NOT EXISTS (SELECT 1 FROM reviews WHERE puzzle = puzzles.id)" : "";
  const position = query.match ? "search.rowid" : "puzzles.rowid";
  const terms = query.match ? [query.match] : [];
  const statement = db.prepare(`
    SELECT ${position} AS position, id, rating, fen, moves, popularity
    FROM puzzles ${query.match ? "JOIN search ON puzzles.rowid = search.rowid" : ""}
    WHERE ${query.match ? "search MATCH ? AND" : ""} ${position} BETWEEN ? AND ?
      AND rating BETWEEN ? AND ? ${exclude}
    ORDER BY ${position}
  `);

  const puzzles: Puzzle[] = [];
  let from = next ?? start;
  for (let round = pass ?? 0; round < 2; round++) {
    const ranges: [number, number][] = [[from, from < start ? start - 1 : last]];
    if (from >= start && start > 1) ranges.push([1, start - 1]);
    for (const [low, high] of ranges) {
      for (const row of statement.iterate(...terms, low, high, query.min, query.max)) {
        if (puzzlePass(row.position, row.popularity, seed) !== round) continue;
        if (puzzles.length === batchSize) {
          return { puzzles, cursor: [start, row.position, seed, round].join(".") };
        }
        puzzles.push(readPuzzle(row));
      }
    }
    from = start;
  }
  return { puzzles, cursor: null };
}

export function searchMixedPuzzles(db: DatabaseSync, query: Query) {
  const page = searchPuzzles(db, query, true);
  // One pool of reviews per search. Later pages continue through unseen puzzles.
  if (query.cursor) return page;
  // Unary + keeps SQLite looking up each due puzzle by its unique ID. The
  // tag index builds one membership set instead of running a search per ID.
  const match = query.match ? "AND +p.rowid IN (SELECT rowid FROM search WHERE search MATCH ?)" : "";
  const terms = query.match ? [query.match] : [];
  const due = db.prepare(`
    SELECT p.id, p.rating, p.fen, p.moves, r.streak
    FROM reviews r CROSS JOIN puzzles p ON p.id = r.puzzle
    WHERE r.due <= date('now', 'localtime') AND p.rating BETWEEN ? AND ? ${match}
    ORDER BY r.due
  `);
  let clean = 60;
  let missed = 40;
  for (const { id, rating, fen, moves, streak } of due.iterate(query.min, query.max, ...terms)) {
    if (streak) {
      if (!clean) continue;
      clean--;
    } else {
      if (!missed) continue;
      missed--;
    }
    const index = Math.floor(Math.random() * (page.puzzles.length + 1));
    page.puzzles.splice(index, 0, readPuzzle({ id, rating, fen, moves }));
    if (!clean && !missed) break;
  }
  return page;
}

export function servePuzzles(request: IncomingMessage, response: ServerResponse, next?: () => void) {
  const url = request.url ?? "";
  const path = "/api/puzzles";
  if (url !== path && !url.startsWith(path + "?")) {
    if (next) return next();
    return response.writeHead(404).end();
  }
  if (request.method !== "GET") return response.writeHead(405, { Allow: "GET" }).end();
  const query = readQuery(new URLSearchParams(url.slice(path.length)));
  if (!query) return response.writeHead(400).end();

  response.setHeader("Cache-Control", "no-store");
  let db: DatabaseSync | undefined;
  try {
    db = new DatabaseSync("data/puzzles.sqlite", { readOnly: true });
    const page = searchPuzzles(db, query);
    response.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(page));
  } catch (error) {
    console.error("Puzzle search failed.", error);
    response.writeHead(503).end();
  } finally {
    db?.close();
  }
}
