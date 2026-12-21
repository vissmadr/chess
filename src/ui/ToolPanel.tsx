import { createContext, createSignal, onCleanup, onMount, Show, useContext } from "solid-js";
import type { JSX } from "solid-js";
import { ErrorStack } from "./ErrorNotice";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

const panels = {
  Editor: { icon: "editor", letter: 0 },
  Evaluation: { icon: "evaluation", letter: 1 },
  Analysis: { icon: "analysis", letter: 0 },
  Explore: { icon: "compass", letter: 1 },
  Repertoire: { icon: "book", letter: 0 },
  Computer: { icon: "ai", letter: 0 },
  Puzzles: { icon: "puzzle", letter: 0 },
  Programs: { icon: "calendar", letter: 3 },
  Drills: { icon: "target", letter: 0 },
  Coordinates: { icon: "coordinates", letter: 1 },
  Stats: { icon: "trophy", letter: 1 },
  Moves: { icon: "moves", letter: 0 },
  Settings: { icon: "settings", letter: 5 },
} as const;

const PanelShortcuts = createContext<{
  active: () => boolean;
  buttons: Map<string, HTMLButtonElement>;
}>();

export function createPanelShortcuts() {
  const [active, setActive] = createSignal(false);
  const buttons = new Map<string, HTMLButtonElement>();

  function handleShortcut(event: KeyboardEvent, key: string, promoting: boolean) {
    if (key === "w" && (!promoting || active())) {
      event.preventDefault();
      if (!event.repeat) setActive(value => !value);
      return;
    }
    if (!active() || promoting) return;
    const button = buttons.get(key);
    if (!button) return;
    event.preventDefault();
    if (event.repeat) return;
    button.scrollIntoView({ block: "nearest" });
    button.click();
  }

  function Panels(props: { inert: boolean; progress: JSX.Element; children: JSX.Element }) {
    let tools!: HTMLDivElement;
    onMount(() => tools.style.setProperty("--tool-count", String(tools.childElementCount)));

    return (
      <PanelShortcuts.Provider value={{ active, buttons }}>
        <div class={styles.panels} inert={props.inert} aria-keyshortcuts="W">
          <span class={styles.spoken} role="status">{active() ? "Panel shortcuts on" : "Panel shortcuts off"}</span>
          <ErrorStack>
            {props.progress}
            <div ref={tools} class={styles.tools}>{props.children}</div>
          </ErrorStack>
        </div>
      </PanelShortcuts.Provider>
    );
  }

  return { active, handleShortcut, Panels };
}

export function PanelSpinner() {
  return <span class={styles.spinner} aria-hidden="true" />;
}

export function ToolPanel(props: {
  title: keyof typeof panels;
  detail?: JSX.Element;
  action?: JSX.Element;
  enabled: boolean;
  onToggle: () => void;
  children: JSX.Element;
}) {
  const shortcuts = useContext(PanelShortcuts);
  const { icon, letter } = panels[props.title];
  const key = props.title.charAt(letter).toLowerCase();

  function register(button: HTMLButtonElement) {
    if (!shortcuts) return;
    if (shortcuts.buttons.has(key)) throw new Error("Duplicate panel shortcut " + key);
    shortcuts.buttons.set(key, button);
    onCleanup(() => shortcuts.buttons.delete(key));
  }

  return (
    <section class={styles.panel} aria-label={props.title}>
      <h2>
        <button ref={register} class={styles.toggle} aria-label={props.title} aria-expanded={props.enabled}
          aria-keyshortcuts={shortcuts?.active() ? key.toUpperCase() : undefined} onClick={props.onToggle}>
          <Icon name={icon} />
          <span>
            {props.title.slice(0, letter)}
            <span class={styles.shortcut}>{props.title.charAt(letter)}</span>
            {props.title.slice(letter + 1)}
          </span>
          {props.detail}
        </button>
        {props.action}
      </h2>
      <Show when={props.enabled}>{props.children}</Show>
    </section>
  );
}
