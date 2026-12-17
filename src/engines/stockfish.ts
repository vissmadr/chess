import { createUciSearch } from "./uci.ts";

export function createStockfish(directory: string) {
  function createWorker() {
    // Stockfish reads its WASM URL from the worker's location hash.
    const wasm = new URL(directory + "stockfish-19-lite-single.wasm", location.href);
    return new Worker(directory + "worker.js#" + encodeURIComponent(wasm.href));
  }

  return {
    credit: {
      name: "Stockfish 19 Lite",
      license: "GPLv3",
      licenseUrl: directory + "Copying.txt",
      sourceUrl: "https://github.com/nmrugg/stockfish.js/tree/v19.0.2",
    },
    search({ skill, milliseconds }: { skill: number; milliseconds: number }) {
      return createUciSearch(createWorker, { milliseconds, options: { "Skill Level": skill } });
    },
  };
}
