import { createSignal, Show } from "solid-js";
import type { JSX } from "solid-js";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

export function ToolPanel(props: {
  title: string;
  icon: "evaluation" | "ai";
  onClose?: () => void;
  children: JSX.Element;
}) {
  const [enabled, setEnabled] = createSignal(false);

  function toggle() {
    if (enabled()) props.onClose?.();
    setEnabled(!enabled());
  }

  return (
    <section class={styles.panel} aria-label={props.title}>
      <h2><Icon name={props.icon} /> {props.title}
        <span class={styles.spinner} aria-hidden="true" />
        <button class={styles.toggle} aria-label={props.title} aria-pressed={enabled()}
          aria-expanded={enabled()} onClick={toggle}>{enabled() ? "On" : "Off"}</button>
      </h2>
      <Show when={enabled()}>{props.children}</Show>
    </section>
  );
}
