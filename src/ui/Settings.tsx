import { createMemo, createSignal, For, onMount, Show } from "solid-js";
import { dim } from "./board/brightness";
import type { BoardConfig } from "./board/config";
import { ErrorNotice } from "./ErrorNotice";
import { ToolPanel } from "./ToolPanel";
import layout from "./GameView.module.css";
import styles from "./Settings.module.css";

const colorsKey = "chess.boardColors";
const minBrightness = 60;

function readSetting(key: string) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn("Could not read board settings.", error);
    return null;
  }
}

function createBrightness(key: string) {
  const percent = Number(readSetting(key));
  const [value, setValue] = createSignal(
    Number.isInteger(percent) && percent >= minBrightness && percent <= 100 ? percent : 100,
  );
  return { key, value, setValue };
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
  const saved = readSetting(colorsKey);
  const board = createBrightness("chess.boardBrightness");
  const pieces = createBrightness("chess.pieceBrightness");
  const [selected, setSelected] = createSignal(presets.find(preset => preset.name === saved) ?? original);
  const [failed, setFailed] = createSignal(false);
  const config = createMemo(() => ({
    ...defaults,
    appearance: {
      ...defaults.appearance,
      lightSquareColor: dim(selected().light, board.value()),
      darkSquareColor: dim(selected().dark, board.value()),
      lightSquareLabelColor: dim(defaults.appearance.lightSquareLabelColor, board.value()),
    },
  }));

  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value);
      setFailed(false);
    } catch (error) {
      console.error("Could not save board settings.", error);
      setFailed(true);
    }
  }

  function Brightness(props: { label: string; setting: ReturnType<typeof createBrightness> }) {
    const { key, value, setValue } = props.setting;
    return (
      <label class={layout.slider} ref={element => onMount(() => element.scrollIntoView({ block: "nearest" }))}>
        {props.label}
        <strong>{value()}%</strong>
        <input type="range" min={minBrightness} max="100" value={value()}
          aria-label={props.label} aria-valuetext={value() + "%"}
          onInput={event => setValue(event.currentTarget.valueAsNumber)}
          onChange={event => save(key, event.currentTarget.value)} />
      </label>
    );
  }

  function Panel() {
    const [open, setOpen] = createSignal(false);
    return (
      <ToolPanel title="Settings" enabled={open()} onToggle={() => setOpen(!open())}>
        <div class={styles.heading}>Board colors <strong>{selected().name}</strong></div>
        <div class={styles.presets} role="group" aria-label="Board colors">
          <For each={presets}>{preset => (
            <button aria-label={preset.name} title={preset.name} aria-pressed={selected() === preset}
              onClick={() => {
                setSelected(preset);
                save(colorsKey, preset.name);
              }}>
              <span style={{ "--light": preset.light, "--dark": preset.dark }} />
            </button>
          )}</For>
        </div>
        <Brightness label="Board brightness" setting={board} />
        <Brightness label="Piece brightness" setting={pieces} />
        <Show when={failed()}><ErrorNotice message="Could not save board settings in this browser." /></Show>
      </ToolPanel>
    );
  }

  return { config, pieceBrightness: pieces.value, Panel };
}
