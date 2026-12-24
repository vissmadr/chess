import { createAnalysis, createPlaySearch } from "./search.ts";
import type { Difficulty } from "./search.ts";
import type { Engine, Engines } from "./types.ts";

type Level = {
  label: string;
  lozza: Omit<Difficulty, "milliseconds">;
  stockfish: { skill: number };
};

const levels: readonly Level[] = [
  { label: "Beginner", lozza: { depth: 1, variation: { chance: 0.7, lines: 12 } }, stockfish: { skill: 0 } },
  { label: "Easy", lozza: { depth: 2, variation: { chance: 0.35, lines: 6 } }, stockfish: { skill: 2 } },
  { label: "Normal", lozza: { depth: 4, variation: { chance: 0.15, lines: 3 } }, stockfish: { skill: 5 } },
  { label: "Hard", lozza: { depth: 7 }, stockfish: { skill: 9 } },
  { label: "Expert", lozza: { depth: 11 }, stockfish: { skill: 15 } },
  { label: "Master", lozza: {}, stockfish: { skill: 20 } },
];

function engine(id: "lozza" | "stockfish", label: string, createWorker: () => Worker): Engine {
  return {
    id, label,
    analyze: createAnalysis(createWorker),
    configure(milliseconds) {
      return {
        defaultIndex: 2,
        drillSearch: createPlaySearch(createWorker, { milliseconds }),
        presets: levels.map(level => ({
          label: level.label, search: createPlaySearch(createWorker, { ...level[id], milliseconds }),
        })),
      };
    },
  };
}

export function createEngines(baseUrl: string): Engines {
  function stockfishWorker() {
    const directory = baseUrl + "stockfish/";
    // Stockfish reads its WASM URL from the worker's location hash.
    const wasm = new URL(directory + "stockfish-19-lite-single.wasm", location.href);
    return new Worker(directory + "worker.js#" + encodeURIComponent(wasm.href));
  }

  return [
    engine("lozza", "Lozza 12", () => new Worker(baseUrl + "lozza/lozza12_256.js")),
    engine("stockfish", "Stockfish 19 Lite", stockfishWorker),
  ];
}
