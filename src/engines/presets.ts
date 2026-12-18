import { createLozzaAnalysis, createLozzaSearch } from "./lozza.ts";
import type { Difficulty } from "./lozza.ts";
import type { ComputerOptions, EnginePreset } from "./types.ts";

export function createComputerOptions(baseUrl: string): ComputerOptions {
  const directory = baseUrl + "lozza/";
  const credit = {
    name: "Lozza 12",
    license: "License",
    licenseUrl: directory + "LICENCE.txt",
    sourceUrl: "https://github.com/op12no2/lozza/releases/tag/v12.0",
  };

  function preset(id: string, label: string, difficulty: Difficulty): EnginePreset {
    return { id, label, credit, search: createLozzaSearch(directory, difficulty) };
  }

  const normal = preset("normal", "Normal", {
    depth: 4, milliseconds: 200, variation: { chance: 0.15, lines: 3 },
  });
  return {
    analyze: createLozzaAnalysis(directory),
    defaultPreset: normal,
    presets: [
      preset("beginner", "Beginner", { depth: 1, milliseconds: 100, variation: { chance: 0.7, lines: 12 } }),
      preset("easy", "Easy", { depth: 2, milliseconds: 150, variation: { chance: 0.35, lines: 6 } }),
      normal,
      preset("hard", "Hard", { depth: 7, milliseconds: 300 }),
      preset("expert", "Expert", { milliseconds: 500 }),
      preset("master", "Master", { milliseconds: 2000 }),
    ],
  };
}
