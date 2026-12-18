import { createMemo, createSignal, onCleanup, Show } from "solid-js";
import { notation } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { fetchPuzzles, puzzleLine, solutionStep } from "./puzzle";
import { PuzzleFilters } from "./PuzzleFilters";
import { starterPuzzles } from "./starter-puzzles";
import { defaults } from "../puzzles.ts";
import type { Filters, Puzzle, PuzzlePage } from "../puzzles.ts";
import styles from "./GameView.module.css";

export type Solution = Readonly<{ rating: number; line: readonly Game[] }>;
export type PuzzleCommand = { label: string; run: () => void } | { error: string };

export function createPractice(
  solution: () => Solution | undefined,
  played: () => readonly Game[],
  positionIndex: () => number,
  start: (solution: Solution) => void,
) {
  const [filtering, setFiltering] = createSignal(false);
  const [filters, setFilters] = createSignal(defaults);
  const [puzzles, setPuzzles] = createSignal<readonly Puzzle[]>(starterPuzzles);
  const [index, setIndex] = createSignal(-1);
  const remaining = () => puzzles().length - index() - 1;
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let cursor: string | null = null;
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

  function retry(puzzle: Solution) {
    setHintFor(undefined);
    setSkipped(false);
    setGuided(true);
    start(puzzle);
  }

  function choose(puzzle: Puzzle) {
    retry({ rating: puzzle.rating, line: puzzleLine(puzzle) });
  }

  function apply(filters: Filters, page: PuzzlePage) {
    const first = page.puzzles[0];
    if (!first) throw new Error("Missing first puzzle.");
    choose(first);
    controller.abort();
    controller = new AbortController();
    cursor = page.cursor;
    setLoading(false);
    setFailed(false);
    setFilters(filters);
    setPuzzles(page.puzzles);
    setIndex(0);
    setFiltering(false);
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
    choose(puzzle);
    setIndex(index() - 1);
  }

  function next() {
    const target = index() + 1;
    const puzzle = puzzles()[target];
    if (!puzzle) return;
    try {
      choose(puzzle);
      setIndex(target);
    } catch (error) {
      console.error(error);
      setSkipped(true);
      setPuzzles(items => items.filter((_, i) => i !== target));
    }
    if (remaining() === 10) void loadMore();
  }

  const nextLabel = () => loading() && !remaining() ? "Loading…" : solution() ? "Next puzzle" : "Load";

  function command(key: string): PuzzleCommand | undefined {
    const puzzle = solution();
    if (key === "z" && puzzle) {
      return index() > 0 ? { label: "Previous puzzle", run: previous } : { error: "No previous puzzle" };
    }
    if (key === "x" && puzzle) return { label: "Retry", run: () => retry(puzzle) };
    if (key === "c" && !filtering()) {
      return remaining() ? { label: nextLabel(), run: next } : { error: loading() ? "Loading…" : "No more puzzles" };
    }
  }

  function Setup() {
    return <PuzzleFilters filters={filters()} apply={apply} cancel={() => setFiltering(false)} />;
  }

  function message() {
    if (offSolution()) return "";
    const move = expected();
    if (!move) return "Solved";
    const game = current();
    if (game && hintFor() === game) return notation(game, move);
    return "";
  }

  function Controls(props: { stopAI: () => void }) {
    return (
      <>
        <Show when={solution()}>{puzzle => (
          <>
            <Show when={message()}>{text => <strong role="status">{text()}</strong>}</Show>
            <label>
              <input type="checkbox" checked={guided()} onChange={event => {
                if (event.currentTarget.checked) props.stopAI();
                setGuided(event.currentTarget.checked);
              }} />
              Automatic puzzle replies
            </label>
            <div class={styles.row}>
              <button disabled={index() < 1} title="Previous puzzle (Z then Enter)" onClick={previous}>Previous</button>
              <button class={offSolution() ? styles.errorBorder : undefined}
                title="Retry (X then Enter)" onClick={() => retry(puzzle())}>Retry</button>
              <button disabled={!expected()} onClick={() => setHintFor(current())}>Hint</button>
            </div>
          </>
        )}</Show>
        <span class={styles.spoken} role="status">{offSolution() ? "Off solution" : ""}</span>
        <span class={styles.spoken} role="alert">{skipped() ? "Invalid puzzle skipped" : ""}</span>
        <Show when={!filtering()} fallback={<Setup />}>
          <div class={styles.row}>
            <button onClick={() => setFiltering(true)}>Filters</button>
            <button class={skipped() ? styles.errorBorder : styles.primary} disabled={!remaining()}
              title={nextLabel() + " (C then Enter)"} onClick={next}>
              {nextLabel()}
            </button>
          </div>
        </Show>
        <span class={styles.spoken} role="alert">{failed() ? "Could not load more puzzles." : ""}</span>
        <Show when={failed()}><button class={styles.errorBorder} onClick={loadMore}>Load more</button></Show>
      </>
    );
  }

  return { reply, setGuided, command, Controls };
}
