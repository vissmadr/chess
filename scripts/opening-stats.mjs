// Aggregate the Lichess broadcasts (https://database.lichess.org/#broadcasts, CC BY-SA 4.0).
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Worker, parentPort, workerData } from "node:worker_threads";
import { zstdDecompressSync } from "node:zlib";
import { applyMove, createGame, matchingMoves, uci } from "../src/rules/index.ts";
import { readBroadcast } from "./broadcasts.mjs";

const discoveryPlies = 12;
const minimumGames = 20;
const start = createGame();
const keys = new Set(JSON.parse(readFileSync("data/opening-keys.json", "utf8")));

function months() {
  const files = [];
  for (let year = 2020; year <= 2026; year++) {
    const last = year === 2026 ? 11 : 12;
    for (let month = 1; month <= last; month++) {
      files.push(`lichess_db_broadcast_${year}-${String(month).padStart(2, "0")}.pgn.zst`);
    }
  }
  return files;
}

function records(file) {
  const target = "data/broadcasts/" + file;
  if (process.argv.includes("--download")) {
    const url = "https://database.lichess.org/broadcast/" + file;
    execFileSync("curl", ["-fsSL", "--retry", "3", url, "-o", target]);
  }
  const pgn = zstdDecompressSync(readFileSync(target)).toString();
  return pgn.split(/^\[Event "/m);
}

function readGames() {
  const seen = new Set();
  const games = [];
  let duplicates = 0;
  for (const file of months()) {
    for (const record of records(file)) {
      const game = readBroadcast(record);
      if (!game) continue;
      const { id, opening, result } = game;
      if (id && seen.has(id)) {
        duplicates++;
        continue;
      }
      if (id) seen.add(id);
      games.push({ opening, result });
    }
  }
  console.log(duplicates, "duplicate broadcasts excluded");
  return games;
}

// Keep the first visit per game. Continue outside the book for transpositions.
// Reject the whole record when the opening cannot be replayed from the initial position.
function openingMoves(opening) {
  const moves = new Map();
  let game = start;
  for (const [ply, san] of opening.entries()) {
    const legal = matchingMoves(game, san);
    if (legal.length !== 1) return null;
    if ((ply < discoveryPlies || keys.has(game.key)) && !moves.has(game.key)) moves.set(game.key, uci(legal[0]));
    game = applyMove(game, legal[0]);
  }
  return moves;
}

function collect(games) {
  const positions = new Map();
  let skipped = 0;
  for (const { opening, result } of games) {
    const moves = openingMoves(opening);
    if (!moves) {
      skipped++;
      continue;
    }
    for (const [key, move] of moves) {
      const id = key + " " + move;
      if (!positions.has(id)) positions.set(id, [0, 0, 0]);
      positions.get(id)[result]++;
    }
  }
  return { positions, skipped };
}

function batch(games) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(import.meta.filename, { workerData: games });
    worker.once("error", reject);
    worker.once("message", resolve);
  });
}

if (parentPort) {
  parentPort.postMessage(collect(workerData));
} else {
  mkdirSync("data/broadcasts", { recursive: true });
  const games = readGames();
  const size = Math.ceil(games.length / 4);
  const parts = await Promise.all([0, 1, 2, 3].map(i => batch(games.slice(i * size, (i + 1) * size))));
  const totals = new Map();
  for (const { positions } of parts) {
    for (const [id, counts] of positions) {
      if (!totals.has(id)) totals.set(id, [0, 0, 0]);
      counts.forEach((value, result) => totals.get(id)[result] += value);
    }
  }
  if (!totals.size) throw new Error("No matching games");
  const visits = new Map();
  for (const [id, [white, draws, black]] of totals) {
    const key = id.slice(0, id.lastIndexOf(" "));
    visits.set(key, (visits.get(key) ?? 0) + white + draws + black);
  }
  const rows = [];
  for (const id of [...totals.keys()].sort()) {
    const split = id.lastIndexOf(" ");
    const key = id.slice(0, split);
    if (!keys.has(key) && visits.get(key) < minimumGames) continue;
    rows.push([key, id.slice(split + 1), ...totals.get(id)]);
  }
  const skipped = parts.reduce((sum, p) => sum + p.skipped, 0);
  console.log(games.length - skipped, "games,", skipped, "unreadable records excluded,", rows.length, "moves");
  writeFileSync("data/opening-stats.json", JSON.stringify(rows));
}
