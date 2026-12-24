import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { createInterface } from "node:readline";

const engine = "stockfish-19-lite-single";
const directory = "data/openings/stockfish";
const cache = directory + "/" + engine + "-depth16.json";

export async function bookEvaluations(keys) {
  const scores = new Map(existsSync(cache) ? JSON.parse(readFileSync(cache, "utf8")) : []);
  const missing = [...keys].filter(key => !scores.has(key));
  if (!missing.length) return scores;

  // Run the browser distribution as a CommonJS UCI process.
  mkdirSync(directory, { recursive: true });
  for (const extension of ["js", "wasm"]) {
    copyFileSync(`public/stockfish/${engine}.${extension}`, `${directory}/${engine}.${extension}`);
  }
  writeFileSync(directory + "/package.json", '{"type":"commonjs"}\n');
  const queue = missing.values();
  const workers = Math.min(12, availableParallelism(), missing.length);
  await Promise.all(Array.from({ length: workers }, () => evaluate(queue, scores)));
  writeFileSync(cache, JSON.stringify([...scores].sort()));
  return scores;
}

async function evaluate(queue, scores) {
  const child = spawn(process.execPath, [`${directory}/${engine}.js`], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  child.stdin.write("uci\nisready\n");
  try {
    for (const key of queue) {
      child.stdin.write(`ucinewgame\nposition fen ${key} 0 1\ngo depth 16\n`);
      let score;
      while (true) {
        const { value, done } = await lines.next();
        if (done) throw new Error("Stockfish stopped during " + key);
        if (value.startsWith("bestmove")) break;
        const match = / depth 16 .* score cp (-?\d+) /.exec(value);
        if (match) score = Number(match[1]);
      }
      if (score === undefined) throw new Error("Missing depth 16 evaluation for " + key);
      scores.set(key, key.split(" ")[1] === "w" ? score : -score);
      if (scores.size % 500 === 0) {
        console.log(scores.size, "positions evaluated");
        writeFileSync(cache, JSON.stringify([...scores]));
      }
    }
  } finally {
    child.stdin.end("quit\n");
  }
}
