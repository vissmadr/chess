import { defaults, personalOpening, ratingLimits } from "./puzzles.ts";
import type { Puzzle } from "./puzzles.ts";

export const passes = 4;
export const endings = ["Rooks & pawns", "Rooks", "Pawns", "All endgames"] as const;
export type ProgramSetup = {
  size: number;
  daily: number;
  opening: number;
  ending: typeof endings[number];
  min: number;
  max: number;
  popular: boolean;
};

export const defaultProgram: ProgramSetup = {
  size: 700, daily: 100, opening: 60, ending: "Rooks & pawns",
  min: defaults.min, max: defaults.max, popular: false,
};

export type ProgramStep = { id: number; step: number };
export type ProgramPuzzle = { puzzle: Puzzle; elapsedMs: number; hinted: boolean; mistaken: boolean };
export type Program = ProgramSetup & {
  id: number;
  started: number;
  done: number;
  today: number;
  rounds: { solved: number; clean: number; averageMs: number }[];
  next: ProgramPuzzle | null;
};

function inRange(value: unknown, min: number, max: number, step = 1): value is number {
  return typeof value === "number" && value >= min && value <= max && value % step === 0;
}

export function isProgramSetup(value: unknown): value is ProgramSetup {
  return !!value && typeof value === "object"
    && "size" in value && inRange(value.size, 50, 1050, 50)
    && "daily" in value && inRange(value.daily, 25, 150, 25)
    && "opening" in value && inRange(value.opening, 0, 100, 10)
    && "ending" in value && endings.some(ending => ending === value.ending)
    && "min" in value && inRange(value.min, ratingLimits.min, ratingLimits.max)
    && "max" in value && inRange(value.max, ratingLimits.min, ratingLimits.max)
    && value.min <= value.max && "popular" in value && typeof value.popular === "boolean";
}

export function programMix(setup: ProgramSetup) {
  const opening = setup.size * setup.opening / 100;
  const endgame = setup.size - opening;
  const sources = [{ name: "Personal Opening", tag: personalOpening, count: opening }];
  if (setup.ending === "All endgames") {
    sources.push({ name: "Endgame", tag: "endgame", count: endgame });
  } else {
    let rooks = Math.ceil(endgame / 2);
    if (setup.ending === "Rooks") rooks = endgame;
    if (setup.ending === "Pawns") rooks = 0;
    sources.push({ name: "Rook endgame", tag: "rookEndgame", count: rooks });
    sources.push({ name: "Pawn endgame", tag: "pawnEndgame", count: endgame - rooks });
  }
  return sources.filter(source => source.count > 0);
}
