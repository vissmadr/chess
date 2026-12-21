import type { ProgramStep } from "./program.ts";
import type { Color } from "./rules/index.ts";

export type PuzzleAttempt = {
  kind: "puzzle";
  puzzleId: string;
  program?: ProgramStep;
  rating: number;
  elapsedMs: number;
  hinted: boolean;
  mistaken: boolean;
  solved: boolean;
};

export type Result = { id: string; side: Color } & (PuzzleAttempt | {
  kind: "drill";
  name: string;
  position: number;
  complete: boolean;
} | {
  kind: "coordinates";
  elapsedMs: number;
  correct: number;
  missed: number;
});

export type SaveResult = (result: Result) => void;

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export const periods = ["Today", "7 days", "All time", "Calendar"] as const;
export type Period = typeof periods[number];

export type Activity = { day: number; puzzles: number; drills: number; coordinates: number };

export type Stats = {
  activity: Activity[];
  topics: { topic: string; attempts: number; clean: number; averageMs: number }[];
  puzzles: { attempts: number; clean: number; assisted: number; repeats: number; averageMs: number };
  drills: { name: string; attempts: number; complete: number }[];
  coordinates: { side: Color; correct: number; missed: number; elapsedMs: number; best: number }[];
};
