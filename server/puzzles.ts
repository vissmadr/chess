import { DatabaseSync } from "node:sqlite";
import type { IncomingMessage, ServerResponse } from "node:http";
import { batchSize, ratingLimits, groups, personalOpening } from "../src/puzzles.ts";

const tags = new Set([personalOpening, ...groups.flatMap(group => group.tags)]);

type Query = { min: number; max: number; match: string; cursor: string | null };

export function readQuery(params: URLSearchParams): Query | null {
  const min = Number(params.get("min") ?? ratingLimits.min);
  const max = Number(params.get("max") ?? ratingLimits.max);
  const popular = params.get("popular") ?? "true";
  const selected = params.getAll("tag");
  const cursor = params.get("cursor");
  if (!Number.isInteger(min) || !Number.isInteger(max) || min < ratingLimits.min || max > ratingLimits.max || min > max) return null;
  if (popular !== "true" && popular !== "false") return null;
  if (selected.some(tag => !tags.has(tag))) return null;
  if (cursor !== null && !/^[1-9]\d{0,8}\.[1-9]\d{0,8}$/.test(cursor)) return null;

  const terms = [];
  if (popular === "true") terms.push("popular");
  if (selected.includes(personalOpening)) terms.push(personalOpening);
  for (const group of groups) {
    const matches = group.tags.filter(tag => selected.includes(tag));
    if (matches.length) terms.push("(" + matches.join(" OR ") + ")");
  }
  // Use rating bands to narrow the index scan. SQL checks the exact bounds.
  if (!terms.length || min > ratingLimits.min || max < ratingLimits.max) {
    const bands = [];
    for (let band = Math.floor(min / 100); band <= Math.floor(max / 100); band++) bands.push("r" + band);
    terms.push("(" + bands.join(" OR ") + ")");
  }
  return { min, max, match: terms.join(" AND "), cursor };
}

export function searchPuzzles(db: DatabaseSync, query: Query) {
  const last = db.prepare("SELECT max(rowid) AS last FROM puzzles").get()?.last;
  if (typeof last !== "number") throw new Error("Missing practice puzzles.");

  // Lichess IDs mix ratings and themes. Start at a random row and wrap just once.
  const [origin, next] = query.cursor?.split(".").map(Number) ?? [];
  const start = origin ?? 1 + Math.floor(Math.random() * last);
  const from = next ?? start;
  const statement = db.prepare(`
    SELECT search.rowid AS position, id, rating, fen, moves
    FROM search JOIN puzzles ON puzzles.rowid = search.rowid
    WHERE search MATCH ? AND search.rowid BETWEEN ? AND ? AND rating BETWEEN ? AND ?
    ORDER BY search.rowid LIMIT ?
  `);
  function read(low: number, high: number, limit: number) {
    return statement.all(query.match, low, high, query.min, query.max, limit);
  }

  const rows = read(from, from < start ? start - 1 : last, batchSize + 1);
  if (from >= start && start > 1 && rows.length <= batchSize) {
    rows.push(...read(1, start - 1, batchSize + 1 - rows.length));
  }
  const extra = rows.length > batchSize ? rows.pop() : null;
  const puzzles = rows.map(({ id, rating, fen, moves }) => ({ id, rating, fen, moves }));
  return { puzzles, cursor: extra ? start + "." + extra.position : null };
}

export function servePuzzles(request: IncomingMessage, response: ServerResponse) {
  const [path, params] = (request.url ?? "").split("?");
  if (path !== "/api/puzzles") return response.writeHead(404).end();
  if (request.method !== "GET") return response.writeHead(405, { Allow: "GET" }).end();
  const query = readQuery(new URLSearchParams(params));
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
