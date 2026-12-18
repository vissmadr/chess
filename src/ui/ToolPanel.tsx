import { Show } from "solid-js";
import type { JSX } from "solid-js";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

const icons = {
  Editor: "editor",
  Evaluation: "evaluation",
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
      <h2><Icon name={icons[props.title]} /> {props.title} {props.detail}
        <button class={styles.toggle} aria-label={props.title} aria-pressed={props.enabled}
          aria-expanded={props.enabled} onClick={props.onToggle}>{props.enabled ? "On" : "Off"}</button>
      </h2>
      <Show when={props.enabled}>{props.children}</Show>
    </section>
  );
}
