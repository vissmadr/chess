import { createEvaluation, createBestMoveSearch, createPlaySearch } from "./search.ts";
import type { Difficulty } from "./search.ts";
import type { Engine, Engines } from "./types.ts";

type Level = {
  label: string;
  lozza: Omit<Difficulty, "milliseconds">;
  stockfish: { skill: number };
};

const master = { label: "Master", lozza: {}, stockfish: { skill: 20 } };

const levels: readonly Level[] = [
  { label: "Beginner", lozza: { variation: { chance: 0.75, lines: 12, maxLossCp: 900 } }, stockfish: { skill: 0 } },
  { label: "Easy", lozza: { variation: { chance: 0.55, lines: 8, maxLossCp: 500 } }, stockfish: { skill: 2 } },
  { label: "Normal", lozza: { variation: { chance: 0.35, lines: 5, maxLossCp: 250 } }, stockfish: { skill: 5 } },
  { label: "Hard", lozza: { variation: { chance: 0.2, lines: 3, maxLossCp: 120 } }, stockfish: { skill: 9 } },
  { label: "Expert", lozza: { variation: { chance: 0.08, lines: 2, maxLossCp: 50 } }, stockfish: { skill: 15 } },
  master,
];

function engine(id: "lozza" | "stockfish", label: string, createWorker: () => Worker): Engine {
  return {
    id, label,
    evaluate: createEvaluation(createWorker),
    configure(milliseconds) {
      return {
        endgameSearch: createBestMoveSearch(createWorker, { ...master[id], milliseconds }),
        defaultIndex: 2,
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
