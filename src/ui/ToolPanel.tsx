import { Show } from "solid-js";
import type { JSX } from "solid-js";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

const icons = {
  Puzzles: "puzzle",
  Openings: "book",
  Editor: "editor",
  Evaluation: "evaluation",
  Analysis: "analysis",
  Computer: "ai",
  Coordinates: "coordinates",
  Moves: "moves",
} as const;

export function PanelSpinner() {
  return <span class={styles.spinner} aria-hidden="true" />;
}

export function ToolPanel(props: {
  title: keyof typeof icons;
  detail?: JSX.Element;
  enabled: boolean;
  onToggle: () => void;
  children: JSX.Element;
}) {
  return (
    <section class={styles.panel} aria-label={props.title}>
      <h2>
        <button class={styles.toggle} aria-label={props.title} aria-expanded={props.enabled} onClick={props.onToggle}>
          <Icon name={icons[props.title]} /> {props.title} {props.detail}
        </button>
      </h2>
      <Show when={props.enabled}>{props.children}</Show>
    </section>
  );
}
