import { createMemo, For } from "solid-js";
import type { Candidate } from "../../engines/types.ts";
import type { Game } from "../../rules/index.ts";
import { chances } from "./scores";
import styles from "./OutcomeBar.module.css";

export function OutcomeBar(props: { game: Game; best: Candidate | undefined }) {
  const outcomes = createMemo(() => {
    const game = props.game;
    if (!game.result && !props.best) return;
    const [white, black] = chances(game, props.best);
    const draw = 100 - white - black;
    const label = `White ${white}%, draw ${draw}%, Black ${black}%`;
    return { white, draw, black, label };
  });

  const loading = () => !outcomes();

  return (
    <div class={styles.bar} role="img" aria-busy={loading()} aria-label={outcomes()?.label ?? "Evaluating…"} title={outcomes()?.label}>
      <For each={["white", "draw", "black"] as const}>{side => (
        <div style={{ flex: outcomes()?.[side] ?? 100 / 3 }}>
          <span>{outcomes()?.[side]}%</span>
        </div>
      )}</For>
    </div>
  );
}
