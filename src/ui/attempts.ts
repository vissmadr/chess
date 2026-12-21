import { createSignal } from "solid-js";
import type { ProgramStep } from "../program.ts";
import type { DrillSession } from "../drills.ts";
import type { PuzzleProgress, SaveResult } from "../progress.ts";
import type { Puzzle } from "../puzzles.ts";
import type { Color } from "../rules/index.ts";

export type PreviousAttempt = PuzzleProgress & { id?: string };

export function puzzleAttempt(puzzle: Puzzle, side: Color, save: SaveResult, program?: ProgramStep, previous?: PreviousAttempt) {
  const id = previous?.id ?? crypto.randomUUID();
  let elapsed = previous?.elapsedMs ?? 0;
  let started: number | undefined;
  const [state, setState] = createSignal({
    id, elapsedMs: elapsed, hinted: previous?.hinted ?? false, mistaken: previous?.mistaken ?? false, solved: false,
  });

  function resume() {
    started = performance.now();
  }

  function pause() {
    if (started === undefined) return;
    elapsed += performance.now() - started;
    started = undefined;
    setState(current => current.solved ? current : { ...current, elapsedMs: Math.round(elapsed) });
  }

  function record(event: "hint" | "failure" | "success") {
    const current = state();
    if (current.solved || (event === "hint" && current.hinted) || (event === "failure" && current.mistaken)) return;
    const now = performance.now();
    const result = {
      id, elapsedMs: Math.round(elapsed + (now - (started ?? now))),
      hinted: current.hinted || event === "hint",
      mistaken: current.mistaken || event === "failure",
      solved: event === "success",
    };
    setState(result);
    save({ ...result, kind: "puzzle", side, puzzleId: puzzle.id, rating: puzzle.rating, ...(program && { program }) });
  }

  return { resume, pause, record, state };
}

export function drillAttempt(selection: DrillSession, save?: SaveResult) {
  let finished = false;
  return (complete: boolean) => {
    if (!complete || !save || finished) return;
    finished = true;
    const { drill, index, side } = selection;
    save({ kind: "drill", id: crypto.randomUUID(), name: drill.name, position: index, side, complete });
  };
}

export function repertoireAttempt(side: Color, save?: SaveResult) {
  let finished = false;
  return () => {
    if (!save || finished) return;
    finished = true;
    save({ kind: "repertoire", id: crypto.randomUUID(), side });
  };
}

export function coordinateRun(save?: SaveResult) {
  let run: { side: Color; start: number; correct: number; missed: number } | undefined;

  function begin(side: Color, targets: number) {
    if (save && targets === 64) run = { side, start: performance.now(), correct: 0, missed: 0 };
  }

  function answer(correct: boolean) {
    if (!run) return;
    if (correct) run.correct++;
    else run.missed++;
  }

  function finish() {
    if (!save || !run) return;
    const { side, start, correct, missed } = run;
    run = undefined;
    if (!correct && !missed) return;
    const elapsedMs = Math.max(1, Math.round(performance.now() - start));
    save({ kind: "coordinates", id: crypto.randomUUID(), side, elapsedMs, correct, missed });
  }

  return { begin, answer, finish };
}
