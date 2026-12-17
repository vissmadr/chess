import { batch, createEffect, createSignal, onCleanup, Show } from "solid-js";
import { notation, uci } from "../rules/index.ts";
import type { Game, Move } from "../rules/index.ts";
import { History } from "./History";
import { fetchPuzzles, puzzleLine } from "./puzzle";
import { PuzzleFilters } from "./PuzzleFilters";
import { defaults } from "../puzzles.ts";
import type { Filters, Puzzle, PuzzlePage } from "../puzzles.ts";
import styles from "./GameView.module.css";

export function createPractice(active: () => boolean, orient: (flipped: boolean) => void) {
  const [filtering, setFiltering] = createSignal(true);
  const [filters, setFilters] = createSignal(defaults);
  const [remaining, setRemaining] = createSignal<Puzzle[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let cursor: string | null = null;
  let controller = new AbortController();
  onCleanup(() => controller.abort());

  const [rating, setRating] = createSignal<number>();
  const [line, setLine] = createSignal<Game[]>([]);
  const [progress, setProgress] = createSignal({ step: 0, reached: 0 });
  const [feedback, setFeedback] = createSignal("");
  const step = () => progress().step;
  const side = () => line()[0]?.position.turn;
  const game = () => line()[step()];
  const solution = () => line()[step() + 1]?.lastMove;
  const solved = () => step() === line().length - 1;
  const replying = () => !solved() && step() % 2 === 1;
  const reviewing = () => step() < progress().reached;

  function message() {
    if (feedback()) return feedback();
    if (solved()) return "Puzzle complete";
    if (replying()) return reviewing() ? "Reviewing the reply" : "Correct!";
    return "Find the best move for " + side() + ".";
  }

  function goToStep(step: number) {
    setFeedback("");
    setProgress({ ...progress(), step });
  }

  function advance() {
    const next = step() + 1;
    setFeedback("");
    setProgress({ step: next, reached: next });
  }

  function play(move: Move) {
    const expected = solution();
    if (!expected || uci(move) !== uci(expected)) {
      setFeedback("Try another move.");
      return false;
    }
    advance();
    return true;
  }

  createEffect(() => {
    if (!active() || filtering() || !replying() || reviewing()) return;
    const timer = window.setTimeout(advance, 450);
    onCleanup(() => window.clearTimeout(timer));
  });

  function retry() {
    setFeedback("");
    setProgress({ step: 0, reached: 0 });
    orient(side() === "black");
  }

  function choose(puzzle: Puzzle) {
    const games = puzzleLine(puzzle);
    batch(() => {
      setRating(puzzle.rating);
      setLine(games);
      retry();
    });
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
    return <PuzzleFilters filters={filters()} apply={apply} cancel={game() ? () => setFiltering(false) : null} />;
  }

  function Controls(props: { start: (games: Game[], ai: boolean) => void }) {
    function hint() {
      const current = game();
      const move = solution();
      if (current && move) setFeedback("Hint · " + notation(current, move));
    }

    function continuePlay(ai: boolean) {
      props.start(line().slice(0, step() + 1), ai);
    }

    return (
      <>
        <h2>Puzzles <small>Rating {rating()}</small></h2>
        <button onClick={() => setFiltering(true)}>Filters · {filters().min} – {filters().max}</button>
        <strong role="status">{message()}</strong>
        <div class={styles.row}>
          <button onClick={retry}>Retry</button>
          <button disabled={solved() || replying()} onClick={hint}>Hint</button>
          <button class={styles.primary} disabled={!remaining().length} onClick={next}>
            {loading() && !remaining().length ? "Loading…" : "Next puzzle"}
          </button>
        </div>
        <Show when={failed()}>
          <div role="alert">Could not load more puzzles.</div>
          <button onClick={loadMore}>Try again</button>
        </Show>
        <Show when={!remaining().length && !loading() && !failed()}>
          <p>Last matching puzzle. Apply filters to start a new set.</p>
        </Show>
        <History line={line().slice(0, progress().reached + 1)} cursor={step()} go={goToStep} />
        <h2>Continue from here</h2>
        <div class={styles.row}>
          <button onClick={() => continuePlay(false)}>Play solo</button>
          <button onClick={() => continuePlay(true)}>Play vs AI</button>
        </div>
      </>
    );
  }

  return { game, side, play, disabled: () => replying() || solved(), filtering, Setup, Controls };
}
