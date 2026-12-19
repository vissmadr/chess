import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { repertoire, transpositions } from "./repertoire.mjs";
import { applyMove, createGame, matchingMoves, uci } from "../src/rules/index.ts";

const revision = "48a8c0e733facfdc9a3723fe882e51ec28014074";
const source = "https://raw.githubusercontent.com/lichess-org/chess-openings/" + revision;
const start = createGame();
const lines = [];
const positions = new Map();

function position(game, side, variations) {
  let entry = positions.get(game.key);
  if (!entry) {
    entry = { moves: new Set() };
    positions.set(game.key, entry);
  }
  if (side) {
    entry.practice ??= { white: new Set(), black: new Set() };
    entry.variations ??= { white: new Set(), black: new Set() };
    for (const index of variations) entry.variations[side].add(index);
  }
  return entry;
}

function indexLine(name, pgn, side, variations) {
  let game = start;
  let entry = position(game, side, variations);
  const moves = [];
  for (const token of pgn.split(/\s+/)) {
    if (/^\d+\.$/.test(token)) continue;
    const legal = matchingMoves(game, token);
    if (legal.length !== 1) throw new Error(`Invalid move ${token} in ${name}`);
    const move = uci(legal[0]);
    moves.push(move);
    entry.moves.add(move);
    if (side) entry.practice[side].add(move);
    game = applyMove(game, legal[0]);
    entry = position(game, side, variations);
  }
  return { end: entry, moves };
}

mkdirSync("data/openings", { recursive: true });
for (const part of "abcde") {
  const target = "data/openings/" + part + ".tsv";
  if (process.argv.includes("--download")) {
    execFileSync("curl", ["-fsSL", "--retry", "3", source + "/" + part + ".tsv", "-o", target]);
  }
  const rows = readFileSync(target, "utf8").trim().split(/\r?\n/);
  if (rows.shift() !== "eco\tname\tpgn") throw new Error("Unexpected columns in " + target);
  for (const row of rows) {
    const [eco, name, pgn] = row.split("\t");
    const { end } = indexLine(name, pgn);
    end.name = eco + " · " + name;
  }
}
for (const { family, side, lines: variations, routes } of repertoire) {
  const indexes = new Map();
  function indexOrders(line, matches) {
    const result = indexLine(family, line, side, matches);
    for (const order of transpositions(line, side)) {
      const other = indexLine(family, order, side, matches);
      if (other.end !== result.end) throw new Error("Invalid transposition: " + order);
    }
    return result;
  }

  for (const [name, line] of variations) {
    indexes.set(name, lines.length);
    const { end, moves } = indexOrders(line, [lines.length]);
    lines.push({ family, name, moves });
    end.name ??= family + ": " + name;
  }
  for (const [name, line] of routes) {
    if (name === null) {
      const matches = indexLine(family, line).end.variations?.[side];
      if (!matches?.size) throw new Error("Route does not rejoin the repertoire: " + line);
      indexOrders(line, [...matches]);
      continue;
    }
    if (!indexes.has(name)) throw new Error("Unknown variation " + name);
    indexOrders(line, [indexes.get(name)]);
  }
}
writeFileSync("data/opening-keys.json", JSON.stringify([...positions.keys()]));
console.log(lines.length, "lines and", positions.size, "positions");

if (process.argv.includes("--download") || process.argv.includes("--index")) process.exit(0);

const scores = new Map(JSON.parse(readFileSync("data/opening-scores.json", "utf8")));
const stats = JSON.parse(readFileSync("data/opening-stats.json", "utf8"));
const counts = new Map();
for (const [key, move, white, draws, black] of stats) {
  positions.get(key).moves.add(move);
  counts.set(key + " " + move, [white, draws, black]);
}

function games([, white, draws, black]) {
  return white + draws + black;
}

const rows = [];
let approved = 0;
for (const [key, position] of positions) {
  const game = createGame(key + " 0 1");
  const entries = [...position.moves].map(move => [move, ...(counts.get(key + " " + move) ?? [0, 0, 0])]);
  entries.sort((a, b) => games(b) - games(a));
  const total = entries.reduce((sum, entry) => sum + games(entry), 0);
  for (const entry of entries) {
    const legal = game.moves.find(m => uci(m) === entry[0]);
    if (!legal) throw new Error("Illegal opening move " + entry[0] + " in " + key);
    const next = applyMove(game, legal);
    const popular = games(entry) >= (positions.has(next.key) ? 5 : 20) && games(entry) >= total / 1000;
    const practice = position.practice;
    const inRepertoire = practice?.white.has(entry[0]) || practice?.black.has(entry[0]);
    let book = false;
    if ((popular || inRepertoire) && !next.result) {
      // UCI scores are relative to the side to move, which flips after a move.
      const loss = scores.get(key) + scores.get(next.key);
      if (!Number.isFinite(loss)) throw new Error("Missing evaluation for " + next.key);
      book = loss <= (inRepertoire ? 100 : 65) && scores.get(next.key) < 120;
    }
    entry.push(book);
    if (book) approved++;
  }
  const row = [key, position.name ?? "", entries];
  if (position.practice) {
    row.push([...position.practice.white], [...position.practice.black]);
    row.push([...position.variations.white], [...position.variations.black]);
  }
  rows.push(row);
}
mkdirSync("public/openings", { recursive: true });
writeFileSync("public/openings/lines.json", JSON.stringify(lines) + "\n");
writeFileSync("public/openings/positions.json", JSON.stringify(rows) + "\n");
console.log(approved, "book moves");
