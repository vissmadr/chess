import { createMemo, createSignal, For, Show } from "solid-js";
import type { Engines } from "../engines/types.ts";
import { dim } from "./board/brightness";
import type { BoardConfig } from "./board/config";
import { ErrorNotice } from "./ErrorNotice";
import { ToolPanel } from "./ToolPanel";
import layout from "./GameView.module.css";
import styles from "./Settings.module.css";

const engineKey = "chess.engine";
const difficultyKey = "chess.difficulty";
const timeKey = "chess.calculationMs";
const colorsKey = "chess.boardColors";
const minBrightness = 60;

function readSetting(key: string) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn("Could not read settings.", error);
    return null;
  }
}

function createPercentage(key: string, min: number, fallback: number, max = 100) {
  const percent = Number(readSetting(key) ?? fallback);
  const [value, setValue] = createSignal(
    Number.isInteger(percent) && percent >= min && percent <= max ? percent : fallback,
  );
  return { key, min, max, value, setValue };
}

export function createSettings(defaults: BoardConfig, engines: Engines) {
  const savedEngine = readSetting(engineKey);
  const [engine, setEngine] = createSignal(engines.find(item => item.id === savedEngine) ?? engines[0]);
  const time = Number(readSetting(timeKey));
  const [milliseconds, setMilliseconds] = createSignal(
    time >= 250 && time <= 3000 && time % 50 === 0 ? time : 500,
  );
  const computer = createMemo(() => engine().configure(milliseconds()));
  const savedDifficulty = readSetting(difficultyKey);
  const savedIndex = computer().presets.findIndex(level => level.label === savedDifficulty);
  const [difficulty, setDifficulty] = createSignal(savedIndex < 0 ? computer().defaultIndex : savedIndex);
  const preset = createMemo(() => {
    const level = computer().presets[difficulty()];
    if (!level) throw new Error("Missing computer difficulty.");
    return level;
  });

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
  const board = createPercentage("chess.boardBrightness", minBrightness, 80);
  const pieces = createPercentage("chess.pieceBrightness", minBrightness, 90);
  const pieceSize = createPercentage("chess.pieceSize", 60, 100, 110);
  const nightLight = createPercentage("chess.nightLight", 0, 20);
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
      console.error("Could not save settings.", error);
      setFailed(true);
    }
  }

  function PercentageSlider(props: { label: string; setting: ReturnType<typeof createPercentage> }) {
    const { key, min, max, value, setValue } = props.setting;
    // Keep saved artwork sizes unchanged while every slider ends at 100%.
    const offset = max - 100;
    const percent = () => value() - offset;
    return (
      <label class={layout.slider}>
        {props.label}
        <strong>{percent()}%</strong>
        <input type="range" min={min - offset} max="100" value={percent()}
          aria-label={props.label} aria-valuetext={percent() + "%"}
          onInput={event => setValue(event.currentTarget.valueAsNumber + offset)}
          onChange={() => save(key, String(value()))} />
      </label>
    );
  }

  function Panel() {
    return (
      <ToolPanel title="Settings">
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
        <PercentageSlider label="Board brightness" setting={board} />
        <PercentageSlider label="Piece brightness" setting={pieces} />
        <PercentageSlider label="Piece size" setting={pieceSize} />
        <PercentageSlider label="Night light" setting={nightLight} />
        <section class={styles.engine} aria-labelledby="engine-title">
          <h2 id="engine-title">Engine</h2>
          <div class={layout.pair}>
            <For each={engines}>{item => (
              <button aria-pressed={engine() === item} onClick={() => {
                setEngine(item);
                save(engineKey, item.id);
              }}>{item.label}</button>
            )}</For>
          </div>
          <label class={layout.slider}>
            Difficulty
            <strong>{preset().label}</strong>
            <input type="range" min="0" max={computer().presets.length - 1} value={difficulty()}
              aria-label="Difficulty" aria-valuetext={preset().label}
              onInput={event => setDifficulty(event.currentTarget.valueAsNumber)}
              onChange={() => save(difficultyKey, preset().label)} />
          </label>
          <label class={layout.slider}>
            Calculation time
            <strong>{milliseconds()} ms</strong>
            <input type="range" min="250" max="3000" step="50" value={milliseconds()}
              aria-label="Calculation time" aria-valuetext={milliseconds() + " ms"}
              onInput={event => setMilliseconds(event.currentTarget.valueAsNumber)}
              onChange={event => save(timeKey, event.currentTarget.value)} />
          </label>
        </section>
        <Show when={failed()}><ErrorNotice message="Could not save settings in this browser." /></Show>
      </ToolPanel>
    );
  }

  return {
    engine, milliseconds, config, Panel,
    playSearch: () => preset().search,
    endgameSearch: () => computer().endgameSearch,
    pieceBrightness: pieces.value, pieceSize: pieceSize.value, nightLight: nightLight.value,
  };
}
