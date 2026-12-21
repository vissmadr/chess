import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import type { BoardConfig } from "./board/config";
import { ErrorNotice } from "./ErrorNotice";
import { ToolPanel } from "./ToolPanel";
import styles from "./Settings.module.css";

const storageKey = "chess.boardColors";

function savedColors() {
  try {
    return localStorage.getItem(storageKey);
  } catch (error) {
    console.warn("Could not read board colors.", error);
    return null;
  }
}

export function createSettings(defaults: BoardConfig) {
  const { lightSquareColor, darkSquareColor } = defaults.appearance;
  const original = { name: "Default", light: lightSquareColor, dark: darkSquareColor };
  const presets = [
    original,
    { name: "Walnut", light: "#efd9b7", dark: "#996746" },
    { name: "Sage", light: "#e1e8ca", dark: "#64805c" },
    { name: "Ocean", light: "#cfe4ee", dark: "#52799a" },
    { name: "Clay", light: "#f4d8c6", dark: "#a65f50" },
    { name: "Plum", light: "#e5d9ec", dark: "#82678c" },
  ];
  const saved = savedColors();
  const [selected, setSelected] = createSignal(presets.find(preset => preset.name === saved) ?? original);
  const [failed, setFailed] = createSignal(false);
  const config = createMemo(() => ({
    ...defaults,
    appearance: { ...defaults.appearance, lightSquareColor: selected().light, darkSquareColor: selected().dark },
  }));

  function select(preset: typeof original) {
    setSelected(preset);
    try {
      localStorage.setItem(storageKey, preset.name);
      setFailed(false);
    } catch (error) {
      console.error("Could not save board colors.", error);
      setFailed(true);
    }
  }

  function Panel() {
    const [open, setOpen] = createSignal(false);
    return (
      <ToolPanel title="Settings" enabled={open()} onToggle={() => setOpen(!open())}>
        <div class={styles.heading}>Board colors <strong>{selected().name}</strong></div>
        <div class={styles.presets} role="group" aria-label="Board colors"
          ref={element => onMount(() => element.scrollIntoView({ block: "nearest" }))}>
          <For each={presets}>{preset => (
            <button aria-label={preset.name} title={preset.name} aria-pressed={selected() === preset}
              onClick={() => select(preset)}>
              <span style={{ "--light": preset.light, "--dark": preset.dark }} />
            </button>
          )}</For>
        </div>
        <Show when={failed()}><ErrorNotice message="Could not save board colors in this browser." /></Show>
      </ToolPanel>
    );
  }

  return { config, Panel };
}
