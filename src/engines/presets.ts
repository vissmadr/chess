import { createLozzaAnalysis, createLozzaSearch } from "./lozza.ts";
import type { Difficulty } from "./lozza.ts";
import type { ComputerOptions, EnginePreset } from "./types.ts";

export function createComputerOptions(baseUrl: string): ComputerOptions {
  const workerUrl = baseUrl + "lozza/lozza12_256.js";

  function preset(label: string, difficulty: Difficulty): EnginePreset {
    return { label, search: createLozzaSearch(workerUrl, difficulty) };
  }

  return {
    analyze: createLozzaAnalysis(workerUrl),
    drillSearch: createLozzaSearch(workerUrl, { milliseconds: 500 }),
    defaultIndex: 2,
    presets: [
      preset("Beginner", { depth: 1, milliseconds: 100, variation: { chance: 0.7, lines: 12 } }),
      preset("Easy", { depth: 2, milliseconds: 150, variation: { chance: 0.35, lines: 6 } }),
      preset("Normal", { depth: 4, milliseconds: 200, variation: { chance: 0.15, lines: 3 } }),
      preset("Hard", { depth: 7, milliseconds: 300 }),
      preset("Expert", { milliseconds: 500 }),
      preset("Master", { milliseconds: 2000 }),
    ],
  };
}
