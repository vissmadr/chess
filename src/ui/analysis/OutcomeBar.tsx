import { createMemo, For } from "solid-js";
import type { Candidate } from "../../engines/types.ts";
import type { Game } from "../../rules/index.ts";
import { chances } from "./scores";
import styles from "./OutcomeBar.module.css";

export function OutcomeBar(props: { game: Game | undefined; best: Candidate | undefined; inBook: boolean }) {
  const outcomes = createMemo(() => {
    if (props.inBook) return { white: 1, draw: 1, black: 1, label: "Opening book, no evaluation" };
    const game = props.game;
    if (!game || (!game.result && !props.best)) return;
    const [white, black] = chances(game, props.best);
    const draw = 100 - white - black;
    const label = `White ${white}%, draw ${draw}%, Black ${black}%`;
    return { white, draw, black, label };
  });

  const widths = createMemo<ReturnType<typeof outcomes>>(previous => props.game ? outcomes() ?? previous : undefined);

  return (
    <div class={styles.bar} role="img" aria-busy={!!props.game && !outcomes()}
      aria-label={outcomes()?.label ?? (props.game ? "Evaluating…" : "No evaluation")}>
      <For each={["white", "draw", "black"] as const}>{side => (
        <div style={{ flex: widths()?.[side] ?? 0 }}>
          <span style={{ "--chance": outcomes()?.[side] ?? 0 }}>
            {!props.inBook && outcomes() ? outcomes()?.[side] + "%" : ""}
          </span>
        </div>
      )}</For>
    </div>
  );
}
