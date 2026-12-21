import { createSignal } from "solid-js";
import type { ProgramPuzzle, ProgramStep } from "../program.ts";
import type { DrillSession } from "../drills.ts";
import type { SaveResult } from "../progress.ts";
import type { Puzzle } from "../puzzles.ts";
import type { Color } from "../rules/index.ts";

export function puzzleAttempt(puzzle: Puzzle, side: Color, save: SaveResult, program?: ProgramStep, previous?: ProgramPuzzle) {
  const id = crypto.randomUUID();
  let elapsed = previous?.elapsedMs ?? 0;
  let started: number | undefined;
  let hinted = previous?.hinted ?? false;
  let mistaken = previous?.mistaken ?? false;
  const [solved, setSolved] = createSignal(false);

  function resume() {
    started = performance.now();
  }

  function pause() {
    if (started === undefined) return;
    elapsed += performance.now() - started;
    started = undefined;
  }

  function record(event: "hint" | "failure" | "success") {
    if (solved() || (event === "hint" && hinted) || (event === "failure" && mistaken)) return;
    if (event === "hint") hinted = true;
    if (event === "failure") mistaken = true;
    if (event === "success") setSolved(true);
    const now = performance.now();
    const elapsedMs = Math.round(elapsed + (now - (started ?? now)));
    save({
      kind: "puzzle", id, side, puzzleId: puzzle.id, rating: puzzle.rating, elapsedMs, hinted, mistaken, solved: solved(),
      ...(program && { program }),
    });
  }

  return { resume, pause, record, solved };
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
