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

function stockfishScore(line) {
  const match = / depth 16 .* score cp (-?\d+) /.exec(line);
  if (match) return Number(match[1]);
}

async function evaluate(queue, scores) {
  const path = `${directory}/${engine}.js`;
  for await (const [key, score] of searchPositions(queue, { path, depth: 16, readScore: stockfishScore })) {
    scores.set(key, key.split(" ")[1] === "w" ? score : -score);
    if (scores.size % 500 === 0) {
      console.log(scores.size, "positions evaluated");
      writeFileSync(cache, JSON.stringify([...scores]));
    }
  }
}

export async function* searchPositions(keys, { path, depth, readScore, options = "" }) {
  const child = spawn(process.execPath, [path], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  async function readLine(context) {
    const { value, done } = await lines.next();
    if (done) throw new Error(path + " stopped during " + context);
    return value.trim();
  }

  try {
    child.stdin.write("uci\n" + options + "isready\n");
    while (await readLine("startup") !== "readyok") continue;
    for (const key of keys) {
      child.stdin.write(`ucinewgame\nposition fen ${key} 0 1\ngo depth ${depth}\n`);
      let score;
      while (true) {
        const value = await readLine(key);
        if (value.startsWith("bestmove")) break;
        score = readScore(value) ?? score;
      }
      if (!Number.isFinite(score)) throw new Error("Missing evaluation from " + path + " for " + key);
      yield [key, score];
    }
  } finally {
    child.stdin.end("quit\n");
  }
}
