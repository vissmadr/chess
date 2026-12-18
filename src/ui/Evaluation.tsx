import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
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
  play: (move: Move) => boolean;
  editing: boolean;
}) {
  const [enabled, setEnabled] = createSignal(false);
  const [analysis, setAnalysis] = createSignal<{ game: Game; lines: readonly Candidate[] }>();
  const lines = () => {
    const result = analysis();
    return result && result.game === props.game ? result.lines : [];
  };
  const [failed, setFailed] = createSignal(false);

  createEffect(() => {
    setAnalysis(undefined);
    setFailed(false);
    if (!enabled()) return;
    const game = props.game;
    if (!game || game.result) return;
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    props.analyze(game, signal).then(result => {
      if (signal.aborted) return;
      if (!result.length) throw new Error("Analysis returned no moves.");
      setAnalysis({ game, lines: result });
    }).catch(error => {
      if (signal.aborted) return;
      console.error("Evaluation failed.", error);
      setFailed(true);
    });
  });

  function report(game: Game) {
    const [white, black] = chances(game, lines()[0]);
    return (
      <>
        <div class={styles.odds}>
          <span>White {white}%</span><span>Draw {100 - white - black}%</span><span>Black {black}%</span>
        </div>
        <div class={styles.bar} aria-hidden="true">
          <div style={{ width: white + "%" }} /><div style={{ width: black + "%" }} />
        </div>
        <Show when={!game.result}>
          <div class={styles.row}>
            <For each={lines()}>{line => (
              <button class={styles.candidate} disabled={props.editing} onClick={() => props.play(line.move)}>
                {notation(game, line.move)} <small>{scoreText(line)}</small>
              </button>
            )}</For>
          </div>
          <small>Estimated outcomes · Scores from White’s side</small>
        </Show>
      </>
    );
  }

  return (
    <section class={styles.panel} aria-label="Evaluation">
      <h2>Evaluation
        <button class={styles.toggle} aria-label="Evaluation" aria-pressed={enabled()}
          onClick={() => setEnabled(!enabled())}>{enabled() ? "On" : "Off"}</button>
      </h2>
      <Show when={enabled()}>
        <Show when={props.game} fallback={<p>Set a valid position to evaluate.</p>}>{game => (
          <Show when={game().result || lines().length} fallback={
            <Show when={failed()} fallback={<p class={styles.pending} role="status">Evaluating…</p>}>
              <p role="alert">Evaluation unavailable. Toggle to retry.</p>
            </Show>
          }>
            {report(game())}
          </Show>
        )}</Show>
      </Show>
    </section>
  );
}
