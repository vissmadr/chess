import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { Analyze, Candidate } from "../engines/types.ts";
import { notation } from "../rules/index.ts";
import type { Game, Move } from "../rules/index.ts";
import styles from "./GameView.module.css";

function scoreText({ score, mate }: Candidate) {
  const sign = score > 0 ? "+" : score < 0 ? "−" : "";
  return sign + (mate ? "M" + Math.abs(score) : (Math.abs(score) / 100).toFixed(2));
}

function chances(game: Game, best?: Candidate): [number, number] {
  if (game.result === "Checkmate") return game.position.turn === "black" ? [100, 0] : [0, 100];
  if (game.result || best?.forcedDraw) return [0, 0];
  if (!best) throw new Error("Missing best move for an unfinished game.");
  if (best.mate) return best.score > 0 ? [100, 0] : [0, 100];

  // Heuristic: each side reaches 50% win probability at a two-pawn advantage.
  const win = (cp: number) => Math.round(100 / (1 + Math.exp((200 - cp) / 140)));
  return [win(best.score), win(-best.score)];
}

export function Evaluation(props: {
  game: Game | null;
  analyze: Analyze;
  milliseconds: number;
  setMilliseconds: (value: number) => void;
  play: (move: Move) => boolean;
  editing: boolean;
  preview: (move: Move | undefined) => void;
}) {
  // Show the time while dragging, but start a new search only on commit.
  const [sliderTime, setSliderTime] = createSignal(props.milliseconds);
  const timeLabel = () => sliderTime() + " ms";
  const [analysis, setAnalysis] = createSignal<{ game: Game; lines: readonly Candidate[] }>();
  const lines = createMemo(() => {
    const result = analysis();
    return result && result.game === props.game ? result.lines : [];
  });
  const [failed, setFailed] = createSignal(false);

  createEffect(() => {
    setAnalysis(undefined);
    setFailed(false);
    const game = props.game;
    if (!game || game.result) return;
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => {
      controller.abort();
      props.preview(undefined);
    });
    props.analyze(game, props.milliseconds, signal).then(result => {
      if (signal.aborted) return;
      if (!result.length) throw new Error("Analysis returned no moves.");
      setAnalysis({ game, lines: result });
    }).catch(error => {
      if (signal.aborted) return;
      console.error("Evaluation failed.", error);
      setFailed(true);
    });
  });

  const outcomes = createMemo(() => {
    const game = props.game;
    if (!game || (!game.result && !lines().length)) return;
    const [white, black] = chances(game, lines()[0]);
    const draw = 100 - white - black;
    const label = `White ${white}%, draw ${draw}%, Black ${black}%`;
    return { white, draw, black, label };
  });

  const barRatios = createMemo<ReturnType<typeof outcomes>>(previous => outcomes() ?? previous);
  const loading = () => !!props.game && !failed() && !outcomes();

  function candidate(index: number) {
    const move = () => lines()[index]?.move;
    // Keep only the text during fade-out. The old move is immediately unavailable.
    const text = createMemo<{ label: string; score: string }>(previous => {
      const game = props.game;
      const line = lines()[index];
      if (!game || !line) return previous;
      return { label: notation(game, line.move), score: scoreText(line) };
    }, { label: "", score: "" });

    function play() {
      const current = move();
      if (current && !props.editing) props.play(current);
    }

    return (
      <button class={styles.candidate} disabled={!move()} aria-disabled={props.editing || !move()}
        aria-label={move() ? undefined : "No suggestion"}
        onMouseEnter={() => props.preview(move())} onMouseLeave={() => props.preview(undefined)}
        onFocus={() => props.preview(move())} onBlur={() => props.preview(undefined)}
        onClick={play}>
        <span>{text().label}</span>
        <small>{text().score}</small>
      </button>
    );
  }

  return (
    <>
      <Show when={props.game && !failed()} fallback={
        <div class={styles.evaluationStatus}>
          <Show when={failed()} fallback={
            <span role="status">Set a valid position to evaluate.</span>
          }>
            <span role="alert">Evaluation unavailable. Toggle to retry.</span>
          </Show>
        </div>
      }>
        <div class={styles.bar} role="img" aria-busy={loading()} aria-label={outcomes()?.label ?? "Evaluating…"} title={outcomes()?.label}>
          <For each={["white", "draw", "black"] as const}>{side => (
            <div style={{ flex: barRatios()?.[side] ?? 100 / 3 }}>
              <span>{barRatios()?.[side]}%</span>
            </div>
          )}</For>
        </div>
      </Show>
      <div class={styles.choices} role="group" aria-busy={loading()} aria-label="Suggested moves and scores for White">
        <For each={[0, 1, 2]}>{candidate}</For>
      </div>
      <label class={styles.slider}>
        Search time
        <strong>{timeLabel()}</strong>
        <input type="range" min="250" max="3000" step="50" value={sliderTime()}
          aria-label="Search time" aria-valuetext={timeLabel()}
          onInput={event => setSliderTime(event.currentTarget.valueAsNumber)}
          onChange={event => props.setMilliseconds(event.currentTarget.valueAsNumber)} />
      </label>
    </>
  );
}
