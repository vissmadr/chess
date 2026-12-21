import type { ProgramStep } from "./program.ts";
import type { Color } from "./rules/index.ts";

export type PuzzleProgress = { elapsedMs: number; hinted: boolean; mistaken: boolean };

type PuzzleAttempt = PuzzleProgress & {
  kind: "puzzle";
  puzzleId: string;
  program?: ProgramStep;
  rating: number;
  solved: boolean;
};

export type Completion = {
  kind: "drill";
  name: string;
  position: number;
} | {
  kind: "repertoire";
};

export type Result = { id: string; side: Color } & (PuzzleAttempt | Completion | {
  kind: "coordinates";
  elapsedMs: number;
  correct: number;
  missed: number;
});

export type SaveResult = (result: Result) => void;

export function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

export function isResultId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
}

export function isPuzzleProgress(value: unknown): value is PuzzleProgress {
  return !!value && typeof value === "object"
    && "elapsedMs" in value && isCount(value.elapsedMs)
    && "hinted" in value && typeof value.hinted === "boolean"
    && "mistaken" in value && typeof value.mistaken === "boolean";
}

export const periods = ["Today", "7 days", "All time", "Calendar"] as const;
export type Period = typeof periods[number];

export type Activity = { day: number; puzzles: number; solved: number; drills: number; repertoire: number; coordinates: number };

export const maxChartBars = { Today: 7, "7 days": 7, "All time": 10, Calendar: 0 };
export type TrainingBar = {
  from: number;
  to: number;
  attempts: number;
  solved: number;
  drills: number;
  repertoire: number;
  correct: number;
  missed: number;
};

export type PuzzleScore = { attempts: number; solved: number; averageMs: number };

export function accuracy(solved: number, attempts: number) {
  return attempts ? Math.round(solved * 1000 / attempts) / 10 + "%" : "—";
}

export type Stats = {
  chart: TrainingBar[];
  activity: Activity[];
  puzzles: PuzzleScore & { repeats: number };
  drills: number;
  repertoire: number;
  coordinates: { side: Color; correct: number; missed: number; best: number }[];
};
