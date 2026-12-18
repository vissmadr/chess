import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { lessons } from "../src/openings/lessons.ts";
import { openingHistory } from "../src/openings/index.ts";
import { applyMove, createGame, lastMoveText, matchingMoves, uci } from "../src/rules/index.ts";

const revision = "48a8c0e733facfdc9a3723fe882e51ec28014074";
const source = "https://raw.githubusercontent.com/lichess-org/chess-openings/" + revision;
const start = createGame();
const lines = [];
const positions = new Map();

function position(game) {
  let entry = positions.get(game.key);
  if (!entry) {
    entry = { moves: new Set() };
    positions.set(game.key, entry);
  }
  return entry;
}

function indexLine(name, pgn) {
  let game = start;
  const moves = [];
  for (const token of pgn.split(/\s+/)) {
    if (/^\d+\.$/.test(token)) continue;
    const legal = matchingMoves(game, token);
    if (legal.length !== 1) throw new Error(`Invalid move ${token} in ${name}`);
    const move = uci(legal[0]);
    moves.push(move);
    position(game).moves.add(move);
    game = applyMove(game, legal[0]);
  }
  return { end: position(game), moves };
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
    const { end, moves } = indexLine(name, pgn);
    end.name = eco + " · " + name;
    lines.push({ eco, name, moves });
  }
}
// Include exercise positions in the statistics without assigning them ECO names.
for (const lesson of lessons) {
  for (const line of lesson.lines) indexLine(lesson.name, line);
}
writeFileSync("data/opening-keys.json", JSON.stringify([...positions.keys()]));
console.log(lines.length, "lines and", positions.size, "positions");

if (process.argv.includes("--download")) process.exit(0);

// Some variations share both a name and a length. Show their final moves in the picker.
const groups = Map.groupBy(lines, line => line.eco + " " + line.name + " " + line.moves.length);
for (const group of groups.values()) {
  if (group.length === 1) continue;
  for (const line of group) line.ending = openingHistory(line).slice(1).slice(-3).map(lastMoveText).join(" ");
}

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
    let book = false;
    if (popular && !next.result) {
      // UCI scores are relative to the side to move, which flips after a move.
      const loss = scores.get(key) + scores.get(next.key);
      if (!Number.isFinite(loss)) throw new Error("Missing evaluation for " + next.key);
      book = loss <= 65 && scores.get(next.key) < 120;
    }
    entry.push(book);
    if (book) approved++;
  }
  rows.push([key, position.name ?? "", entries]);
}
mkdirSync("public/openings", { recursive: true });
writeFileSync("public/openings/lines.json", JSON.stringify(lines) + "\n");
writeFileSync("public/openings/positions.json", JSON.stringify(rows) + "\n");
console.log(approved, "book moves");
