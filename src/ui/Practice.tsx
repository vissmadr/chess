import { batch, createEffect, createMemo, createSignal, on, onCleanup, Show } from "solid-js";
import type { ProgramStep } from "../program.ts";
import type { createProgress } from "./Stats";
import { createWoodpecker } from "./Woodpecker";
import { puzzleAttempt } from "./attempts";
import { practiceBookmark } from "../practice-bookmark.ts";
import type { PreviousAttempt } from "./attempts";
import { notation } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { fetchPuzzles } from "./puzzle";
import { puzzleLine, solutionStep } from "../puzzle-line.ts";
import { PuzzleFilters } from "./PuzzleFilters";
import { starterPuzzles } from "./starter-puzzles";
import { defaults } from "../puzzles.ts";
import type { Filters, Puzzle, PuzzlePage } from "../puzzles.ts";
import styles from "./GameView.module.css";

export type Solution = Readonly<{
  index: number;
  program: ProgramStep | undefined;
  rating: number;
  line: readonly Game[];
  attempt: ReturnType<typeof puzzleAttempt> | undefined;
}>;

export function createPractice(
  board: () => Solution | undefined,
  played: () => readonly Game[],
  positionIndex: () => number,
  visible: () => boolean,
  progress: ReturnType<typeof createProgress>,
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
    (next, step) => choose(next.puzzle, -1, step, next),
  );
  const solution = () => {
    const puzzle = board();
    if (programMode()) return woodpecker.active() ? puzzle : undefined;
    return puzzle?.program ? undefined : puzzle;
  };
  const saved = progress.bookmark;
  const [bookmark, setBookmark] = createSignal(saved && { index: 0, attempt: saved.attempt });
  const [filters, setFilters] = createSignal(saved?.filters ?? defaults);
  const [puzzles, setPuzzles] = createSignal<readonly Puzzle[]>(saved?.puzzles ?? starterPuzzles);
  const index = () => solution()?.index ?? -1;
  const remaining = () => puzzles().length - index() - 1;
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let cursor = saved?.cursor ?? null;
  let controller = new AbortController();
  onCleanup(() => controller.abort());

  const [skipped, setSkipped] = createSignal(false);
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
    const puzzle = board();
    if (!puzzle?.attempt || puzzle.program) return;
    const attempt = puzzle.attempt.state();
    setBookmark(attempt.solved ? undefined : { index: puzzle.index, attempt });
    if (attempt.solved) return;
    const page = { puzzles: puzzles(), cursor };
    progress.save?.(practiceBookmark(attempt, filters(), page, puzzle.index));
  });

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
    setSkipped(false);
    setGuided(true);
    start(puzzle);
  }

  function retry() {
    const currentPuzzle = solution();
    if (currentPuzzle) startPuzzle(currentPuzzle);
  }

  function choose(puzzle: Puzzle, index: number, program?: ProgramStep, previous?: PreviousAttempt) {
    const line = puzzleLine(puzzle);
    const first = line[0];
    if (!first) throw new Error("Missing puzzle position.");
    const attempt = progress.save && puzzleAttempt(puzzle, first.position.turn, progress.save, program, previous);
    startPuzzle({ index, program, rating: puzzle.rating, line, attempt });
  }

  function apply(filters: Filters, page: PuzzlePage) {
    const first = page.puzzles[0];
    if (!first) throw new Error("Missing first puzzle.");
    batch(() => {
      choose(first, 0);
      controller.abort();
      controller = new AbortController();
      cursor = page.cursor;
      setLoading(false);
      setFailed(false);
      setFilters(filters);
      setPuzzles(page.puzzles);
      setFiltering(false);
    });
  }

  async function loadMore() {
    if (!cursor || loading()) return;
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    try {
      const page = await fetchPuzzles(filters(), cursor, signal);
      if (signal.aborted) return;
      cursor = page.cursor;
      setPuzzles(items => [...items, ...page.puzzles]);
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setFailed(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  function previous() {
    const puzzle = puzzles()[index() - 1];
    if (!puzzle) return;
    choose(puzzle, index() - 1);
  }

  function next() {
    const resume = solution() ? undefined : bookmark();
    const target = resume?.index ?? index() + 1;
    const puzzle = puzzles()[target];
    if (!puzzle) return;
    try {
      choose(puzzle, target, undefined, resume?.attempt);
    } catch (error) {
      console.error(error);
      setBookmark(undefined);
      setSkipped(true);
      setPuzzles(items => items.filter((_, i) => i !== target));
    }
    if (remaining() <= 10 && !failed()) void loadMore();
  }

  function nextLabel() {
    if (loading() && !remaining()) return "Loading…";
    if (solution()) return "Next puzzle";
    return bookmark() ? "Resume" : "Load";
  }

  const solved = () => !!solution() && !offSolution() && !expected();
  const canStart = () => !filtering() && remaining() > 0 && (!solution() || solved());

  function startOrAdvance() {
    if (programMode()) return woodpecker.advance();
    if (canStart()) next();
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
              <button disabled={index() < 1} title="Previous puzzle" onClick={previous}>Previous</button>
            </Show>
            <button class={offSolution() ? styles.errorBorder : undefined}
              aria-keyshortcuts="Shift+S" title="Retry (Shift+S)" onClick={retry}>Retry</button>
            <button disabled={!expected()} onClick={hint}>Hint</button>
          </div>
        </Show>
        <span class={styles.spoken} role="status">{offSolution() ? "Off solution" : ""}</span>
        <Show when={programMode()}>
          <Show when={progress.unsaved()}><small role="alert">Unsaved · Retry save in Stats</small></Show>
          <woodpecker.Controls />
        </Show>
        <Show when={!programMode()}>
          <span class={styles.spoken} role="alert">{skipped() ? "Invalid puzzle skipped" : ""}</span>
          <Show when={!filtering()} fallback={
            <PuzzleFilters reviews={!!progress.save} filters={filters()} apply={apply} cancel={() => setFiltering(false)} />
          }>
            <div class={styles.row}>
              <button onClick={() => setFiltering(true)}>Filters</button>
              <button class={skipped() ? styles.errorBorder : styles.primary} disabled={!remaining()}
                aria-keyshortcuts={canStart() ? "S" : undefined}
                title={canStart() ? nextLabel() + " (S)" : nextLabel()} onClick={next}>
                {nextLabel()}
              </button>
            </div>
          </Show>
          <span class={styles.spoken} role="alert">{failed() ? "Could not load more puzzles." : ""}</span>
          <Show when={failed()}><button class={styles.errorBorder} onClick={loadMore}>Load more</button></Show>
        </Show>
      </>
    );
  }

  return { solution, reply, setGuided, solved, offSolution, startOrAdvance, retry, Controls, ProgramReport: woodpecker.ProgramReport };
}
