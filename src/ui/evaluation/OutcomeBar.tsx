import { createMemo, For } from "solid-js";
import styles from "./OutcomeBar.module.css";

export function OutcomeBar(props: { active: boolean; neutral: boolean; chances: readonly [number, number] | undefined }) {
  const outcomes = createMemo(() => {
    if (props.neutral) return { white: 33, draw: 33, black: 33, label: "White 33%, draw 33%, Black 33%" };
    if (!props.chances) return;
    const [white, black] = props.chances;
    const draw = 100 - white - black;
    const label = `White ${white}%, draw ${draw}%, Black ${black}%`;
    return { white, draw, black, label };
  });

  const widths = createMemo<ReturnType<typeof outcomes>>(previous => props.active ? outcomes() ?? previous : undefined);

  return (
    <div class={styles.bar} role="img" aria-busy={props.active && !outcomes()}
      aria-label={outcomes()?.label ?? (props.active ? "Evaluating…" : "No evaluation")}>
      <For each={["white", "draw", "black"] as const}>{side => (
        <div style={{ flex: widths()?.[side] ?? 0 }}>
          <span style={{ "--chance": outcomes()?.[side] ?? 0 }}>
            {outcomes() ? outcomes()?.[side] + "%" : ""}
          </span>
        </div>
      )}</For>
    </div>
  );
}
