import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { Analyze, Candidate } from "../../engines/types.ts";
import { notation } from "../../rules/index.ts";
import type { Game, Move } from "../../rules/index.ts";
import gameStyles from "../GameView.module.css";
import styles from "./Evaluation.module.css";
import { chances, scoreText } from "./scores";
import { defaultSearchMs, SearchTime } from "./SearchTime";
import { PanelSpinner, ToolPanel } from "../ToolPanel";

type EvaluationProps = {
  game: Game | null;
  analyze: Analyze;
  play: (move: Move) => boolean;
  canPlay: boolean;
  preview: (move: Move | undefined) => void;
};

export function Evaluation(props: EvaluationProps) {
  const [open, setOpen] = createSignal(false);
  const [milliseconds, setMilliseconds] = createSignal(defaultSearchMs);

  return (
    <ToolPanel title="Evaluation" detail={<PanelSpinner />} enabled={open()} onToggle={() => setOpen(!open())}>
      <Suggestions {...props} milliseconds={milliseconds()} />
      <SearchTime milliseconds={milliseconds()} setMilliseconds={setMilliseconds} />
    </ToolPanel>
  );
}

function Suggestions(props: EvaluationProps & { milliseconds: number }) {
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
      if (current && props.canPlay) props.play(current);
    }

    return (
      <button class={styles.candidate} disabled={!move()} aria-disabled={!props.canPlay || !move()}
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
        <div class={[styles.evaluationStatus, failed() && gameStyles.errorBorder].filter(Boolean).join(" ")} />
      }>
        <div class={styles.bar} role="img" aria-busy={loading()} aria-label={outcomes()?.label ?? "Evaluating…"} title={outcomes()?.label}>
          <For each={["white", "draw", "black"] as const}>{side => (
            <div style={{ flex: barRatios()?.[side] ?? 100 / 3 }}>
              <span>{barRatios()?.[side]}%</span>
            </div>
          )}</For>
        </div>
      </Show>
      <span class={gameStyles.spoken} role="alert">{failed() ? "Evaluation unavailable" : ""}</span>
      <div class={gameStyles.choices} role="group" aria-busy={loading()} aria-label="Suggested moves and scores for White">
        <For each={[0, 1, 2]}>{candidate}</For>
      </div>
    </>
  );
}
