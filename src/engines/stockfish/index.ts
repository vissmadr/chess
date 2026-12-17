import { searchWorker } from "../search-worker.ts";
import type { EngineSearch } from "../types.ts";
import { startUci } from "./uci.ts";
import type { StockfishLimits } from "./uci.ts";

export function createStockfish(directory: string) {
  return {
    credit: {
      name: "Stockfish 19 Lite",
      license: "GPLv3",
      licenseUrl: directory + "Copying.txt",
      sourceUrl: "https://github.com/nmrugg/stockfish.js/tree/v19.0.2",
    },
    search(limits: StockfishLimits): EngineSearch {
      return (game, signal) => searchWorker(
        () => {
          // Stockfish reads its WASM URL from the worker's location hash.
          const wasm = new URL(directory + "stockfish-19-lite-single.wasm", location.href);
          return new Worker(directory + "worker.js#" + encodeURIComponent(wasm.href));
        },
        signal,
        send => startUci(game, limits, send),
      );
    },
  };
}
