import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
import { searchPositions } from "./book-evaluations.mjs";
import { applyUciMove, createGame } from "../src/rules/index.ts";

// Run the bundled UCI engine in Node's CommonJS mode, outside the browser.
const engine = "data/openings/lozza.cjs";
copyFileSync("public/lozza/lozza12_256.js", engine);
const indexed = new Set(JSON.parse(readFileSync("data/opening-keys.json", "utf8")));
const stats = JSON.parse(readFileSync("data/opening-stats.json", "utf8"));
for (const [key, move, white, draws, black] of stats) {
  indexed.add(key);
  if (white + draws + black < 20) continue;
  const game = createGame(key + " 0 1");
  const next = applyUciMove(game, move);
  if (!next) throw new Error(`Illegal broadcast move ${move} in ${key}.`);
  indexed.add(next.key);
}
const scores = new Map();

function lozzaScore(line) {
  const match = / score (cp|mate) (-?\d+)/.exec(line);
  if (!match) return;
  const score = Number(match[2]);
  return match[1] === "cp" ? score : Math.sign(score) * 10000;
}

async function evaluate(batch) {
  const positions = batch.filter(key => !createGame(key + " 0 1").result);
  const settings = { path: engine, depth: 9, readScore: lozzaScore, options: "setoption name Hash value 4\n" };
  for await (const [key, score] of searchPositions(positions, settings)) {
    scores.set(key, score);
    if (scores.size % 1000 === 0) console.log(scores.size, "positions checked");
  }
}

const keys = [...indexed];
const workers = 6;
await Promise.all(Array.from({ length: workers }, (_, i) =>
  evaluate(keys.filter((_, j) => j % workers === i))));
writeFileSync("data/opening-scores.json", JSON.stringify([...scores].sort()));
