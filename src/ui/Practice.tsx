import { createEffect, createMemo, createSignal, For, onCleanup } from "solid-js";
import { notation, uci } from "../rules/index.ts";
import type { Game, Move } from "../rules/index.ts";
import { History } from "./History";
import { puzzleLine } from "./puzzle";
import puzzles from "./puzzles.json";
import styles from "./GameView.module.css";

export function createPractice(active: () => boolean) {
  const [progress, setProgress] = createSignal({ index: 0, step: 0, reached: 0 });
  const [feedback, setFeedback] = createSignal("");
  const index = createMemo(() => progress().index);
  const step = () => progress().step;
  const line = createMemo(() => {
    const item = puzzles[index()];
    if (!item) throw new Error("Missing puzzle.");
    return puzzleLine(item);
  });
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
    setProgress({ index: index(), step: next, reached: next });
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
    if (!active() || !replying() || reviewing()) return;
    const timer = window.setTimeout(advance, 450);
    onCleanup(() => window.clearTimeout(timer));
  });

  function Controls(props: {
    orient: (flipped: boolean) => void;
    start: (games: Game[], ai: boolean) => void;
  }) {
    function loadPuzzle(index: number) {
      setFeedback("");
      setProgress({ index, step: 0, reached: 0 });
      props.orient(side() === "black");
    }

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
        <h2>Puzzles <small>Lichess · {puzzles.length} puzzles</small></h2>
        <select aria-label="Choose puzzle" value={index()} onChange={event => loadPuzzle(event.currentTarget.selectedIndex)}>
          <For each={puzzles}>{(item, number) => (
            <option value={number()}>#{number() + 1} · Rating {item.rating} · {item.id}</option>
          )}</For>
        </select>
        <strong role="status">{message()}</strong>
        <div class={styles.row}>
          <button onClick={() => loadPuzzle(index())}>Retry</button>
          <button disabled={solved() || replying()} onClick={hint}>Hint</button>
          <button class={styles.primary} onClick={() => loadPuzzle((index() + 1) % puzzles.length)}>Next puzzle</button>
        </div>
        <History line={line().slice(0, progress().reached + 1)} cursor={step()} go={goToStep} />
        <h2>Continue from here</h2>
        <div class={styles.row}>
          <button onClick={() => continuePlay(false)}>Play solo</button>
          <button onClick={() => continuePlay(true)}>Play vs AI</button>
        </div>
      </>
    );
  }

  return { game, side, play, disabled: () => replying() || solved(), Controls };
}
