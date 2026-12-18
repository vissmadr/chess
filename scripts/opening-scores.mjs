import { spawn } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";
import { applyMove, createGame, uci } from "../src/rules/index.ts";

// Run the bundled UCI engine in Node's CommonJS mode, outside the browser.
const engine = "data/openings/lozza.cjs";
copyFileSync("public/lozza/lozza12_256.js", engine);
const keys = JSON.parse(readFileSync("data/opening-keys.json", "utf8"));
const indexed = new Set(keys);
const stats = JSON.parse(readFileSync("data/opening-stats.json", "utf8"));
for (const [key, move, white, draws, black] of stats) {
  if (white + draws + black < 20) continue;
  const game = createGame(key + " 0 1");
  const legal = game.moves.find(m => uci(m) === move);
  if (!legal) throw new Error(`Illegal broadcast move ${move} in ${key}.`);
  const next = applyMove(game, legal);
  if (indexed.has(next.key)) continue;
  indexed.add(next.key);
  keys.push(next.key);
}
const scores = new Map();

async function evaluate(batch) {
  const child = spawn(process.execPath, [engine], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  child.stdin.write("uci\nsetoption name Hash value 4\n");
  try {
    for (const key of batch) {
      const fen = key + " 0 1";
      if (createGame(fen).result) continue;
      child.stdin.write("ucinewgame\nposition fen " + fen + "\ngo depth 9\n");
      let score;
      while (true) {
        const { value, done } = await lines.next();
        if (done) throw new Error("Engine stopped during " + fen);
        if (value.startsWith("bestmove")) break;
        const match = / score (cp|mate) (-?\d+)/.exec(value);
        if (match) score = match[1] === "cp" ? Number(match[2]) : Math.sign(Number(match[2])) * 10000;
      }
      if (!Number.isFinite(score)) throw new Error("No score for " + fen);
      scores.set(key, score);
      if (scores.size % 1000 === 0) console.log(scores.size, "positions checked");
    }
  } finally {
    child.stdin.end();
  }
}

const workers = 6;
await Promise.all(Array.from({ length: workers }, (_, i) =>
  evaluate(keys.filter((_, j) => j % workers === i))));
writeFileSync("data/opening-scores.json", JSON.stringify([...scores].sort()));
