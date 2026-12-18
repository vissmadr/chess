import { Show } from "solid-js";
import type { JSX } from "solid-js";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

export function ToolPanel(props: {
  title: string;
  icon: "editor" | "evaluation" | "ai";
  enabled: boolean;
  onToggle: () => void;
  children: JSX.Element;
}) {
  return (
    <section class={styles.panel} aria-label={props.title}>
      <h2><Icon name={props.icon} /> {props.title}
        <Show when={props.icon !== "editor"}><span class={styles.spinner} aria-hidden="true" /></Show>
        <button class={styles.toggle} aria-label={props.title} aria-pressed={props.enabled}
          aria-expanded={props.enabled} onClick={props.onToggle}>{props.enabled ? "On" : "Off"}</button>
      </h2>
      <Show when={props.enabled}>{props.children}</Show>
    </section>
  );
}
