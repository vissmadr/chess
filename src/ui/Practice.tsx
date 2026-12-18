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

export function createPractice(
  solution: () => Solution | undefined,
  played: () => readonly Game[],
  positionIndex: () => number,
  start: (solution: Solution) => void,
) {
  const [filtering, setFiltering] = createSignal(false);
  const [filters, setFilters] = createSignal(defaults);
  const [remaining, setRemaining] = createSignal<Puzzle[]>(starterPuzzles);
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let cursor: string | null = null;
  let controller = new AbortController();
  onCleanup(() => controller.abort());

  const [feedback, setFeedback] = createSignal("");
  const [hintFor, setHintFor] = createSignal<Game>();
  const [guided, setGuided] = createSignal(true);
  const current = () => played()[positionIndex()];
  const step = createMemo(() => {
    const puzzle = solution();
    if (!puzzle) return -1;
    return solutionStep(puzzle.line, played(), positionIndex());
  });
  const expected = () => step() < 0 ? null : solution()?.line[step() + 1]?.lastMove;
  const reply = () => guided() && step() % 2 === 1 ? expected() : null;

  function retry(puzzle: Solution) {
    setHintFor(undefined);
    setFeedback("");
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
    setRemaining(page.puzzles.slice(1));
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
      setRemaining(items => [...items, ...page.puzzles]);
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setFailed(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  function next() {
    const [puzzle, ...rest] = remaining();
    if (!puzzle) return;
    try {
      choose(puzzle);
    } catch (error) {
      console.error(error);
      setFeedback("Invalid puzzle skipped. Try the next one.");
    }
    setRemaining(rest);
    if (rest.length === 10) void loadMore();
  }

  function Setup() {
    return <PuzzleFilters filters={filters()} apply={apply} cancel={() => setFiltering(false)} />;
  }

  function message() {
    if (step() === -1) return "Off solution · Undo to try again";
    const move = expected();
    if (!move) return "Solved";
    const game = current();
    if (game && hintFor() === game) return "Hint · " + notation(game, move);
    return game?.position.turn === "white" ? "White to move" : "Black to move";
  }

  function Controls(props: { stopAI: () => void }) {
    return (
      <section class={styles.panel} aria-label="Puzzles">
        <h2>Puzzles <Show when={solution()}>{puzzle => <small>Rating {puzzle().rating}</small>}</Show></h2>
        <Show when={solution()}>{puzzle => (
          <>
            <strong role="status">{message()}</strong>
            <label>
              <input type="checkbox" checked={guided()} onChange={event => {
                if (event.currentTarget.checked) props.stopAI();
                setGuided(event.currentTarget.checked);
              }} />
              Automatic puzzle replies
            </label>
            <div class={styles.row}>
              <button onClick={() => retry(puzzle())}>Retry</button>
              <button disabled={!expected()} onClick={() => setHintFor(current())}>Hint</button>
            </div>
          </>
        )}</Show>
        <Show when={feedback()}><div role="alert">{feedback()}</div></Show>
        <Show when={!filtering()} fallback={<Setup />}>
          <div class={styles.row}>
            <button onClick={() => setFiltering(true)}>Filters · {filters().min}–{filters().max}</button>
            <button class={styles.primary} disabled={!remaining().length} onClick={next}>
              {loading() && !remaining().length ? "Loading…" : solution() ? "Next puzzle" : "Load puzzle"}
            </button>
          </div>
        </Show>
        <Show when={failed()}>
          <div role="alert">Could not load more puzzles.</div>
          <button onClick={loadMore}>Try again</button>
        </Show>
        <Show when={!remaining().length && !loading() && !failed()}>
          <p>Last puzzle</p>
        </Show>
      </section>
    );
  }

  return { reply, setGuided, Controls };
}
