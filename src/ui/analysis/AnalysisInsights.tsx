import { For, Show } from "solid-js";
import { distinctPositions } from "./analysis-report.ts";
import type { Exercise, Report } from "./analysis-report.ts";
import styles from "./Analysis.module.css";

function record(result: { wins: number; draws: number; losses: number }) {
  return result.wins + " W · " + result.draws + " D · " + result.losses + " L";
}

export function AnalysisInsights(props: {
  report: Report;
  patterns: boolean;
  solved: ReadonlySet<Exercise>;
  start: (set: Exercise[]) => void;
}) {
  return (
    <Show when={props.patterns} fallback={
      <>
        <For each={props.report.colors}>{row => (
          <div class={styles.summary}><strong>{row.side === "white" ? "White" : "Black"}</strong>{record(row)}</div>
        )}</For>
        <For each={props.report.stats}>{row => (
          <div class={styles.results}>
            <div class={styles.summary}><strong>{row.phase} · {row.reached}</strong>{record(row.results)}</div>
            <div class={styles.summary}>Gave up a lead <span>{row.surrendered}</span></div>
            <div class={styles.summary}>Drop of 10+ percentage points <span>{row.costly}</span></div>
            <div class={styles.summary}>Finished ahead / behind <span>{row.ahead} / {row.behind}</span></div>
            <Show when={row.behind}>
              <small>From behind · {record(row.behindResults)}</small>
            </Show>
            <Show when={row.enteredAhead}>
              <small>Won after entering ahead · {row.converted} / {row.enteredAhead}</small>
            </Show>
          </div>
        )}</For>
        <small>Counts are games. Results include every game that reached the phase with a known outcome.
          Ahead means at least 60% estimated score, behind at most 40%. A lead is lost when your move
          brings it to 50% or less, even if you recover.</small>
      </>
    }>
      <small>Games with a miss / games with that opportunity. Select a pattern to practice.</small>
      <For each={props.report.patterns} fallback={<span>No pattern repeated in three games.</span>}>{pattern => {
        const set = distinctPositions(pattern.examples.filter(item => !props.solved.has(item)));
        return (
          <button class={styles.pattern} disabled={!set.length} onClick={() => props.start(set)}>
            <span class={styles.summary}>{pattern.label}<strong>{pattern.games} / {pattern.total}</strong></span>
            <small>{pattern.detail}</small>
          </button>
        );
      }}</For>
      <small>At least three games per pattern. Opening moves may come from different positions.
        Opening misses cost at least 5 percentage points of estimated score. Later themes use 10.</small>
    </Show>
  );
}
