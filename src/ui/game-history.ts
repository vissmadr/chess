import type { DrillSession } from "../endgames/drills.ts";
import type { TrainingLine } from "../openings/training.ts";
import type { Game } from "../rules/index.ts";
import type { VariationCommand } from "./hotkeys";
import type { Solution } from "./puzzles/Practice";

type Line = Readonly<{
  line: readonly Game[];
  cursor: number;
  session?:
    | { kind: "drill"; selection: DrillSession; finish: () => void }
    | { kind: "puzzle"; solution: Solution }
    | { kind: "opening"; training: TrainingLine; finish: () => void };
}>;

export type HistoryState = Line & {
  readonly other?: { kind: "main" | "variation"; history: Line };
};

export function canMakeMain(current: HistoryState) {
  return current.other?.kind === "main" && current.line !== current.other.history.line;
}

export function changeVariation(current: HistoryState, command: VariationCommand): HistoryState {
  const { other, ...visible } = current;
  if (command === "Make main line") return canMakeMain(current) ? visible : current;
  if (command === "Discard variation") {
    if (!other) return current;
    return other.kind === "main" ? other.history : visible;
  }

  if (!other) {
    // Share snapshots, but keep the practice session exclusively on the main line.
    const { line, cursor } = visible;
    return { line, cursor, other: { kind: "main", history: visible } };
  }
  if (other.kind === "main" && current.line === other.history.line) return other.history;
  const kind = other.kind === "main" ? "variation" : "main";
  return { ...other.history, other: { kind, history: visible } };
}
