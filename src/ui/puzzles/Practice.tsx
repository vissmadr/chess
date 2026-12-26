import { createEffect, createMemo, createSignal, onCleanup, Show } from "solid-js";
import type { ProgramStep, PuzzleProgress } from "../../progress.ts";
import { puzzleLine, solutionStep } from "../../puzzle-line.ts";
import type { Puzzle } from "../../puzzles.ts";
import { notation } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import { puzzleAttempt } from "../attempts";
import { ErrorNotice } from "../ErrorNotice";
import type { Progress } from "../progress";
import { createPuzzleSet } from "./puzzle-set";
import { PuzzleFilters } from "./PuzzleFilters";
import { createWoodpecker } from "./Woodpecker";
import { shortcutTitle } from "../hotkeys";
import { useShortcut } from "../ToolPanel";
import styles from "../GameView.module.css";

type Source = { index: number; program?: never } | { program: ProgramStep; index?: never };

export type Solution = Readonly<Source & {
  line: ReturnType<typeof puzzleLine>;
  attempt: ReturnType<typeof puzzleAttempt> | undefined;
}>;

export function createPractice(
  board: () => Solution | undefined,
  played: () => readonly Game[],
  positionIndex: () => number,
  puzzlesVisible: () => boolean,
  programsVisible: () => boolean,
  progress: Progress,
  start: (solution: Solution) => void,
) {
  const [filtering, setFiltering] = createSignal(false);
  const woodpecker = createWoodpecker(
    () => !!progress.profile && programsVisible(), progress, () => board()?.program,
    (next, step) => choose(next.puzzle, { program: step }, next),
  );
  const freePuzzle = () => {
    const puzzle = board();
    if (puzzle && !puzzle.program) return puzzle;
  };
  const free = createPuzzleSet(freePuzzle, (puzzle, index) => choose(puzzle, { index }), () => progress.setStale(true));
  const programPuzzle = () => woodpecker.active() ? board() : undefined;
  const solution = () => {
    if (puzzlesVisible()) return freePuzzle();
    if (programsVisible()) return programPuzzle();
  };
  const [hintFor, setHintFor] = createSignal<Game>();
  const current = () => played()[positionIndex()];
  const step = createMemo(() => {
    const puzzle = solution();
    if (!puzzle) return -1;
    return solutionStep(puzzle.line, played(), positionIndex());
  });
  const expected = () => step() < 0 ? null : solution()?.line[step() + 1]?.lastMove;
  const offSolution = () => !!solution() && step() < 0;
  const reply = () => step() % 2 === 1 ? expected() : null;

  createEffect(() => {
    const attempt = solution()?.attempt;
    if (!attempt) return;
    const updateClock = () => !document.hidden && document.hasFocus() ? attempt.resume() : attempt.pause();
    updateClock();
    document.addEventListener("visibilitychange", updateClock);
    window.addEventListener("blur", attempt.pause);
    window.addEventListener("focus", updateClock);
    onCleanup(() => {
      document.removeEventListener("visibilitychange", updateClock);
      window.removeEventListener("blur", attempt.pause);
      window.removeEventListener("focus", updateClock);
      attempt.pause();
    });
  });

  function hint() {
    solution()?.attempt?.record("hint");
    setHintFor(current());
  }

  function startPuzzle(puzzle: Solution) {
    setHintFor(undefined);
    start(puzzle);
  }

  function retry() {
    const currentPuzzle = solution();
    if (currentPuzzle) startPuzzle(currentPuzzle);
  }

  function choose(puzzle: Puzzle, source: Source, previous?: PuzzleProgress) {
    const line = puzzleLine(puzzle);
    const first = line[0];
    const attempt = progress.save && puzzleAttempt(puzzle, first.position.turn, progress.save, source.program, previous);
    startPuzzle({ ...source, line, attempt });
  }

  const solved = () => !!solution() && !offSolution() && !expected();
  const canStart = () => !filtering() && free.remaining() > 0 && (!solution() || solved());

  function startOrAdvance() {
    if (programsVisible()) return woodpecker.advance();
    if (canStart()) free.next();
  }

  const [advanceFrom, setAdvanceFrom] = createSignal<Game>();

  function advanceProgram() {
    if (woodpecker.busy()) setAdvanceFrom(current());
    else woodpecker.advance();
  }

  createEffect(() => {
    const game = advanceFrom();
    if (!game) return;
    if (game === current() && solution()?.program && !progress.unsaved() && !progress.stale()) {
      if (woodpecker.busy()) return;
      woodpecker.advance();
    }
    setAdvanceFrom(undefined);
  });

  function boardAction() {
    if (offSolution()) return retry;
    if (!solved()) return;
    if (puzzlesVisible()) return canStart() ? free.next : undefined;
    if (solution()?.attempt?.state().solved && (woodpecker.busy() || woodpecker.canAdvance())) {
      return advanceProgram;
    }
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

  function Controls() {
    const shortcut = useShortcut();
    return (
      <>
        <Show when={solution()}>
          <Show when={message()}>{text => <strong role="status">{text()}</strong>}</Show>
          <div class={styles.row}>
            <Show when={puzzlesVisible()}>
              <button disabled={free.index() < 1} title="Previous puzzle" onClick={free.previous}>Previous</button>
            </Show>
            <button class={offSolution() ? styles.errorBorder : undefined}
              aria-keyshortcuts={shortcut("Retry")} title={shortcutTitle("Retry", shortcut("Retry"))}
              onClick={retry}>Retry</button>
            <button disabled={!expected()} onClick={hint}>Hint</button>
          </div>
        </Show>
        <span class={styles.spoken} role="status">{offSolution() ? "Off solution" : ""}</span>
      </>
    );
  }

  function PuzzleControls() {
    const shortcut = useShortcut();
    return (
      <>
        <Show when={free.skipped()}><ErrorNotice message="Invalid puzzle skipped." /></Show>
        <Show when={freePuzzle() && !filtering()} fallback={
          <PuzzleFilters reviews={!!progress.save} filters={free.filters()} apply={free.apply}
            close={() => setFiltering(false)} load={freePuzzle() ? undefined : free.next} />
        }>
          <div class={styles.pair}>
            <button onClick={() => setFiltering(true)}>Filters</button>
            <button class={free.skipped() ? styles.errorBorder : styles.primary} disabled={!free.remaining() && !free.failed()}
              aria-keyshortcuts={canStart() ? shortcut("Start / Advance") : undefined}
              title={canStart() ? shortcutTitle(free.nextLabel(), shortcut("Start / Advance")) : free.nextLabel()} onClick={free.next}>
              {free.nextLabel()}
            </button>
          </div>
        </Show>
        <Show when={free.failed()}>
          <ErrorNotice message="Could not load more puzzles." action={{ label: "Load more", run: free.loadMore }} />
        </Show>
      </>
    );
  }

  return {
    solution, filtering, reply, solved, offSolution, boardAction, startOrAdvance, retry,
    Controls, PuzzleControls, ProgramControls: woodpecker.Controls,
  };
}
