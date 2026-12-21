import { For } from "solid-js";
import { accuracy } from "../../progress.ts";
import type { PuzzleScore } from "../../progress.ts";
import styles from "./Stats.module.css";

export function PuzzleScores(props: { rows: PuzzleScore[] }) {
  return (
    <table class={styles.scores} aria-label="Results by pass">
      <thead><tr><th>Pass</th><th>Solves</th><th>Misses</th><th>Accuracy</th><th aria-label="Average time">Avg.</th></tr></thead>
      <tbody>
        <For each={props.rows}>{(row, index) => (
          <tr>
            <th>{index() + 1}</th>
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
