import { For } from "solid-js";
import { accuracy } from "../progress.ts";
import type { PuzzleScore } from "../progress.ts";
import styles from "./Stats.module.css";

export function PuzzleScores(props: { rows: (PuzzleScore & { topic?: string })[]; group: "Topic" | "Pass" }) {
  return (
    <table class={styles.scores} aria-label={props.group === "Pass" ? "Results by pass" : "Woodpecker results by topic"}>
      <thead><tr><th>{props.group}</th><th>Solves</th><th>Misses</th><th>Accuracy</th><th aria-label="Average solve time">Avg.</th></tr></thead>
      <tbody>
        <For each={props.rows}>{(row, index) => (
          <tr>
            <th>{row.topic ?? index() + 1}</th>
            <td>{row.solved}</td>
            <td>{row.attempts - row.solved}</td>
            <td>{accuracy(row.solved, row.attempts)}</td>
            <td>{row.solved ? (row.averageMs / 1000).toFixed(1) + " s" : "—"}</td>
          </tr>
        )}</For>
      </tbody>
    </table>
  );
}
