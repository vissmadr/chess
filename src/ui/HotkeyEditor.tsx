import { createSignal, For, Show } from "solid-js";
import { ErrorNotice } from "./ErrorNotice";
import { bindingError, commands, hotkeyName } from "./hotkeys";
import type { Command, Hotkeys } from "./hotkeys";
import styles from "./Settings.module.css";

export function HotkeyEditor(props: { keys: Hotkeys; change: (keys: Hotkeys) => void }) {
  const [editing, setEditing] = createSignal<Command>();
  const [error, setError] = createSignal("");

  function finish() {
    setEditing(undefined);
    setError("");
  }

  function capture(event: KeyboardEvent, command: Command) {
    if (editing() !== command || event.key === "Tab") return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat || event.isComposing || ["Control", "Shift", "Alt", "Meta"].includes(event.key)) return;
    if (event.key === "Escape") return finish();
    const key = event.key === "Backspace" || event.key === "Delete" ? null : hotkeyName(event);
    const message = key && bindingError(props.keys, command, key);
    if (message) return setError(message);
    props.change({ ...props.keys, [command]: key });
    finish();
  }

  return (
    <section class={styles.section} aria-label="Hotkeys">
      <div class={styles.bindings}>
        <For each={commands}>{command => (
          <button type="button" aria-pressed={editing() === command}
            aria-invalid={editing() === command && !!error()}
            onClick={event => {
              event.currentTarget.focus();
              if (editing() === command) finish();
              else setEditing(command);
            }}
            onBlur={finish} on:keydown={event => capture(event, command)}>
            {command}
            <kbd>{editing() === command ? "Press a key" : props.keys[command] ?? "Unbound"}</kbd>
          </button>
        )}</For>
      </div>
      <Show when={error()} keyed>{message => <ErrorNotice message={message} />}</Show>
    </section>
  );
}
