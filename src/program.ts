import { defaults, personalOpening, ratingLimits } from "./puzzles.ts";
import type { Puzzle } from "./puzzles.ts";
import type { PuzzleProgress, PuzzleScore } from "./progress.ts";

export const passes = 4;

export type ProgramSetup = {
  size: number;
  daily: number;
  repertoire: number;
  min: number;
  max: number;
  popular: boolean;
};

export const defaultProgram: ProgramSetup = {
  size: 700, daily: 100, repertoire: 60,
  min: defaults.min, max: defaults.max, popular: false,
};

export type ProgramStep = { id: number; step: number };
export type ProgramPuzzle = PuzzleProgress & { puzzle: Puzzle };
export type Program = ProgramSetup & {
  id: number;
  started: number;
  done: number;
  today: number;
  topics: { name: string; count: number }[];
  rounds: PuzzleScore[];
  next: ProgramPuzzle | null;
};

function inRange(value: unknown, min: number, max: number, step = 1): value is number {
  return typeof value === "number" && value >= min && value <= max && value % step === 0;
}

export function isProgramSetup(value: unknown): value is ProgramSetup {
  return !!value && typeof value === "object"
    && "size" in value && inRange(value.size, 50, 1050, 50)
    && "daily" in value && inRange(value.daily, 25, 150, 25)
    && "repertoire" in value && inRange(value.repertoire, 0, 100, 10)
    && !("opening" in value || "ending" in value)
    && "min" in value && inRange(value.min, ratingLimits.min, ratingLimits.max)
    && "max" in value && inRange(value.max, ratingLimits.min, ratingLimits.max)
    && value.min <= value.max && "popular" in value && typeof value.popular === "boolean";
}

export function programMix(setup: ProgramSetup) {
  const repertoire = setup.size * setup.repertoire / 100;
  return [
    { name: "Repertoire", tags: [personalOpening, "middlegame"], count: repertoire },
    { name: "Endgames", tags: ["endgame"], count: setup.size - repertoire },
  ];
}
