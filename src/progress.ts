import type { Color } from "./rules/index.ts";

export type PuzzleAttempt = {
  kind: "puzzle";
  puzzleId: string;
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

export const periods = ["Today", "7 days", "All time"] as const;
export type Period = typeof periods[number];

export type Stats = {
  puzzles: { attempts: number; clean: number; assisted: number; repeats: number; averageMs: number };
  drills: { name: string; attempts: number; complete: number }[];
  coordinates: { side: Color; correct: number; missed: number; elapsedMs: number; best: number }[];
};
