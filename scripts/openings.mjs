import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { bookEvaluations } from "./book-evaluations.mjs";
import { repertoire, transpositions } from "./repertoire.mjs";
import { readOpeningBook } from "../src/openings/index.ts";
import { applyMove, applyUciMove, createGame, matchingMoves, uci } from "../src/rules/index.ts";

const revision = "48a8c0e733facfdc9a3723fe882e51ec28014074";
const source = "https://raw.githubusercontent.com/lichess-org/chess-openings/" + revision;
const start = createGame();
const lines = [];
const positions = new Map();

function position(key, side, variations) {
  let entry = positions.get(key);
  if (!entry) {
    entry = { moves: new Set() };
    positions.set(key, entry);
  }
  if (side) {
    entry[side] ??= { moves: new Set(), variations: new Set() };
    for (const index of variations) entry[side].variations.add(index);
  }
  return entry;
}

function indexLine(name, pgn, side, variations) {
  let game = start;
  let entry = position(game.key, side, variations);
  const moves = [];
  for (const token of pgn.split(/\s+/)) {
    if (/^\d+\.$/.test(token)) continue;
    const legal = matchingMoves(game, token);
    if (legal.length !== 1) throw new Error(`Invalid move ${token} in ${name}`);
    const move = uci(legal[0]);
    moves.push(move);
    entry.moves.add(move);
    if (side) entry[side].moves.add(move);
    game = applyMove(game, legal[0]);
    entry = position(game.key, side, variations);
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
    if (indexes.has(name)) throw new Error(`Duplicate variation ${name} in ${family}.`);
    indexes.set(name, lines.length);
    const { end, moves } = indexOrders(line, [lines.length]);
    lines.push({ family, name, moves });
    end.name ??= family + ": " + name;
  }
  for (const [name, line] of routes) {
    if (name === null) {
      const matches = indexLine(family, line).end[side]?.variations;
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
  position(key).moves.add(move);
  counts.set(key + " " + move, [white, draws, black]);
}

function games([, white, draws, black]) {
  return white + draws + black;
}

function passesEngineCheck(game, next, inRepertoire) {
  if (next.result) return false;
  // UCI scores are relative to the side to move, which flips after a move.
  const advantage = scores.get(next.key);
  const loss = scores.get(game.key) + advantage;
  if (!Number.isFinite(loss)) throw new Error("Missing evaluation for " + next.key);
  return loss <= (inRepertoire ? 100 : 65) && advantage < 120;
}

function connectTranspositions(game, position) {
  // Append shortcuts after the authored moves so the preferred hint stays first.
  for (const move of game.moves) {
    const next = applyMove(game, move);
    const target = positions.get(next.key);
    if (!target) continue;
    const text = uci(move);
    for (const side of ["white", "black"]) {
      const choices = position[side]?.moves;
      const destination = target[side];
      if (!choices?.size || choices.has(text) || !destination) continue;
      // Only a player move may finish a line.
      if (game.position.turn !== side && !destination.moves.size) continue;
      if (!passesEngineCheck(game, next, true)) continue;
      position.moves.add(text);
      choices.add(text);
    }
  }
}

const rows = [];
const approved = [];
const evaluationKeys = new Set();
for (const [key, position] of positions) {
  const game = createGame(key + " 0 1");
  const { white, black } = position;
  if (white || black) connectTranspositions(game, position);
  const entries = [...position.moves].map(move => [move, ...(counts.get(key + " " + move) ?? [0, 0, 0])]);
  entries.sort((a, b) => games(b) - games(a));
  const total = entries.reduce((sum, entry) => sum + games(entry), 0);
  for (const entry of entries) {
    const [move] = entry;
    const next = applyUciMove(game, move);
    if (!next) throw new Error("Illegal opening move " + move + " in " + key);
    const popular = games(entry) >= (positions.has(next.key) ? 5 : 20) && games(entry) >= total / 1000;
    const inRepertoire = Boolean(white?.moves.has(move) || black?.moves.has(move));
    const book = (popular || inRepertoire) && passesEngineCheck(game, next, inRepertoire);
    if (book) {
      evaluationKeys.add(key);
      evaluationKeys.add(next.key);
      approved.push({ entry, before: key, after: next.key });
    } else {
      entry.push(null);
    }
  }
  const row = [key, position.name ?? "", entries];
  if (white || black) {
    row.push(Array.from(white?.moves ?? []), Array.from(black?.moves ?? []));
    row.push(Array.from(white?.variations ?? []), Array.from(black?.variations ?? []));
  }
  rows.push(row);
}
const evaluations = await bookEvaluations(evaluationKeys);
for (const { entry, before, after } of approved) {
  entry.push([evaluations.get(before), evaluations.get(after)]);
}
readOpeningBook(lines, rows);
mkdirSync("public/openings", { recursive: true });
writeFileSync("public/openings/lines.json", JSON.stringify(lines) + "\n");
writeFileSync("public/openings/positions.json", JSON.stringify(rows) + "\n");
console.log(approved.length, "book moves across", rows.length, "positions");
