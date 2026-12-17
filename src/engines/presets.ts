import { createBuiltInSearch } from "./builtin/index.ts";
import { createLozza } from "./lozza.ts";
import { createStockfish } from "./stockfish.ts";
import type { ComputerOptions, EnginePreset } from "./types.ts";

export function createComputerOptions(baseUrl: string): ComputerOptions {
  const stockfish = createStockfish(baseUrl + "stockfish/");
  const lozza = createLozza(baseUrl + "lozza/");
  const normal: EnginePreset = {
    id: "normal", label: "Normal", credit: stockfish.credit,
    search: stockfish.search({ skill: 0, milliseconds: 300 }),
  };
  return {
    defaultPreset: normal,
    presets: [
      {
        id: "beginner", label: "Beginner",
        search: createBuiltInSearch({ depth: 1, milliseconds: 100, quiescenceDepth: 0, variation: 75 }),
      },
      {
        id: "easy", label: "Easy",
        search: createBuiltInSearch({ depth: 3, milliseconds: 250, quiescenceDepth: 3, variation: 0 }),
      },
      normal,
      {
        id: "hard", label: "Hard", credit: stockfish.credit,
        search: stockfish.search({ skill: 8, milliseconds: 500 }),
      },
      {
        id: "expert", label: "Expert", credit: stockfish.credit,
        search: stockfish.search({ skill: 16, milliseconds: 1000 }),
      },
      {
        id: "master", label: "Master", credit: stockfish.credit,
        search: stockfish.search({ skill: 20, milliseconds: 2000 }),
      },
      {
        id: "lozza", label: "Lozza 12", credit: lozza.credit,
        search: lozza.search({ milliseconds: 500, hashMb: 4 }),
      },
    ],
  };
}
