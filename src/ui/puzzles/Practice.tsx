import { createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js";
import type { ProgramStep } from "../../program.ts";
import { puzzleLine, solutionStep } from "../../puzzle-line.ts";
import type { Puzzle } from "../../puzzles.ts";
import { notation } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import { puzzleAttempt } from "../attempts";
import type { PreviousAttempt } from "../attempts";
import { ErrorNotice } from "../ErrorNotice";
import type { Progress } from "../progress";
import { createPuzzleSet } from "./puzzle-set";
import { PuzzleFilters } from "./PuzzleFilters";
import { createWoodpecker } from "./Woodpecker";
import styles from "../GameView.module.css";

type Source = { index: number; program?: never } | { program: ProgramStep; index?: never };

export type Solution = Readonly<Source & {
  rating: number;
  line: ReturnType<typeof puzzleLine>;
  attempt: ReturnType<typeof puzzleAttempt> | undefined;
}>;

export function createPractice(
  board: () => Solution | undefined,
  played: () => readonly Game[],
  positionIndex: () => number,
  visible: () => boolean,
  progress: Progress,
  start: (solution: Solution) => void,
) {
  const [programMode, setProgramMode] = createSignal(false);
  const [filtering, setFiltering] = createSignal(false);
  createEffect(on(board, puzzle => {
    if (!puzzle) return;
    if (puzzle.program) setFiltering(false);
    setProgramMode(!!puzzle.program);
  }));
  const woodpecker = createWoodpecker(
    () => programMode() && visible(), progress, () => board()?.program,
    (next, step) => choose(next.puzzle, { program: step }, next),
  );
  const freePuzzle = () => {
    const puzzle = board();
    if (puzzle && !puzzle.program) return puzzle;
  };
  const free = createPuzzleSet(freePuzzle, progress, (puzzle, index, attempt) => choose(puzzle, { index }, attempt));
  const solution = () => {
    if (!programMode()) return freePuzzle();
    if (woodpecker.active()) return board();
  };
  const [hintFor, setHintFor] = createSignal<Game>();
  const [guided, setGuided] = createSignal(true);
  const current = () => played()[positionIndex()];
  const step = createMemo(() => {
    const puzzle = solution();
    if (!puzzle) return -1;
    return solutionStep(puzzle.line, played(), positionIndex());
  });
  const expected = () => step() < 0 ? null : solution()?.line[step() + 1]?.lastMove;
  const offSolution = () => !!solution() && step() < 0;
  const reply = () => guided() && step() % 2 === 1 ? expected() : null;

  createEffect(() => {
    const attempt = solution()?.attempt;
    if (!attempt || !visible()) return;
    const updateClock = () => document.hidden ? attempt.pause() : attempt.resume();
    updateClock();
    document.addEventListener("visibilitychange", updateClock);
    onCleanup(() => {
      document.removeEventListener("visibilitychange", updateClock);
      attempt.pause();
    });
  });

  function hint() {
    solution()?.attempt?.record("hint");
    setHintFor(current());
  }

  function startPuzzle(puzzle: Solution) {
    setHintFor(undefined);
    setGuided(true);
    start(puzzle);
  }

  function retry() {
    const currentPuzzle = solution();
    if (currentPuzzle) startPuzzle(currentPuzzle);
  }

  function choose(puzzle: Puzzle, source: Source, previous?: PreviousAttempt) {
    const line = puzzleLine(puzzle);
    const first = line[0];
    const attempt = progress.save && puzzleAttempt(puzzle, first.position.turn, progress.save, source.program, previous);
    startPuzzle({ ...source, rating: puzzle.rating, line, attempt });
  }

  const solved = () => !!solution() && !offSolution() && !expected();
  const canStart = () => !filtering() && free.remaining() > 0 && (!solution() || solved());

  function startOrAdvance() {
    if (programMode()) return woodpecker.advance();
    if (canStart()) free.next();
  }

  function message() {
    if (solved()) {
      const state = solution()?.attempt?.state();
      if (woodpecker.onCurrentStep() && !state?.solved) return "Retry to finish";
      if (state?.hinted || state?.mistaken) return "Complete";
      return "Solved";
    }
    const move = expected();
    if (!move) return "";
    const game = current();
    if (game && hintFor() === game) return notation(game, move);
    return "";
  }

  function Controls(props: { stopAI: () => void }) {
    return (
      <>
        <Show when={progress.save && !filtering()}>
          <div class={styles.pair} role="group" aria-label="Puzzle practice">
            <button aria-pressed={!programMode()} onClick={() => setProgramMode(false)}>Free practice</button>
            <button aria-pressed={programMode()} onClick={() => setProgramMode(true)}>Woodpecker</button>
          </div>
        </Show>
        <Show when={solution()}>
          <Show when={message()}>{text => <strong role="status">{text()}</strong>}</Show>
          <label>
            <input type="checkbox" checked={guided()} onChange={event => {
              if (event.currentTarget.checked) props.stopAI();
              setGuided(event.currentTarget.checked);
            }} />
            Automatic puzzle replies
          </label>
          <div class={styles.row}>
            <Show when={!programMode()}>
              <button disabled={free.index() < 1} title="Previous puzzle" onClick={free.previous}>Previous</button>
            </Show>
            <button class={offSolution() ? styles.errorBorder : undefined}
              aria-keyshortcuts="Shift+S" title="Retry (Shift+S)" onClick={retry}>Retry</button>
            <button disabled={!expected()} onClick={hint}>Hint</button>
          </div>
        </Show>
        <span class={styles.spoken} role="status">{offSolution() ? "Off solution" : ""}</span>
        <Show when={programMode()}>
          <woodpecker.Controls />
        </Show>
        <Show when={!programMode()}>
          <span class={styles.spoken} role="alert">{free.skipped() ? "Invalid puzzle skipped" : ""}</span>
          <Show when={!filtering()} fallback={
            <PuzzleFilters reviews={!!progress.save} filters={free.filters()} apply={(filters, page) => {
              free.apply(filters, page);
              setFiltering(false);
            }} cancel={() => setFiltering(false)} />
          }>
            <div class={styles.row}>
              <button onClick={() => setFiltering(true)}>Filters</button>
              <button class={free.skipped() ? styles.errorBorder : styles.primary} disabled={!free.remaining()}
                aria-keyshortcuts={canStart() ? "S" : undefined}
                title={canStart() ? free.nextLabel() + " (S)" : free.nextLabel()} onClick={free.next}>
                {free.nextLabel()}
              </button>
            </div>
          </Show>
          <Show when={free.failed()}>
            <ErrorNotice message="Could not load more puzzles." action={{ label: "Load more", run: free.loadMore }} />
          </Show>
        </Show>
      </>
    );
  }

  return { solution, reply, setGuided, solved, offSolution, startOrAdvance, retry, Controls, ProgramReport: woodpecker.ProgramReport };
}
