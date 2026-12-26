import { batch, createMemo, createSignal, For, Show } from "solid-js";
import type { Engines } from "../engines/types.ts";
import { dim } from "./board/brightness";
import type { BoardConfig } from "./board/config";
import { createBoardSounds } from "./board/sounds";
import { ErrorNotice } from "./ErrorNotice";
import { HotkeyEditor } from "./HotkeyEditor";
import { defaultHotkeys, readHotkeys } from "./hotkeys";
import { ToolPanel } from "./ToolPanel";
import layout from "./GameView.module.css";
import styles from "./Settings.module.css";

const engineKey = "chess.engine";
const difficultyKey = "chess.difficulty";
const colorsKey = "chess.boardColors";
const styleKey = "chess.boardStyle";
const hotkeysKey = "chess.hotkeys";
const maxSoundGain = 0.75;
const defaultVolume = 80;

function readSetting(key: string) {
  try {
    return localStorage.getItem(key);
  } catch (error) {
    console.warn("Could not read settings.", error);
    return null;
  }
}

function initialVolume() {
  // The original slider stored the gain as a percentage of full output.
  const previous = Number(readSetting("chess.volume") ?? NaN);
  if (!Number.isInteger(previous) || previous < 0 || previous > 100) return defaultVolume;
  return Math.min(100, Math.round(previous / maxSoundGain));
}

function createSlider(key: string, min: number, fallback: number, max = 100, step = 1, initial = fallback) {
  const stored = Number(readSetting(key) ?? initial);
  const [value, setValue] = createSignal(
    Number.isInteger(stored) && stored >= min && stored <= max && (stored - min) % step === 0 ? stored : fallback,
  );
  return { key, min, max, step, value, setValue, fallback };
}

export function createSettings(defaults: BoardConfig, engines: Engines) {
  const [hotkeys, setHotkeys] = createSignal(readHotkeys(readSetting(hotkeysKey)));
  const savedEngine = readSetting(engineKey);
  const [engine, setEngine] = createSignal(engines.find(item => item.id === savedEngine) ?? engines[0]);
  const moveTime = createSlider("chess.calculationMs", 250, 500, 3000, 50);
  const analysisTime = createSlider("chess.analysisMs", 250, 1500, 3000, 50);
  const computer = createMemo(() => engine().configure(moveTime.value()));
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
  ];
  const saved = readSetting(colorsKey);
  const [use3D, setUse3D] = createSignal(readSetting(styleKey) === "3D");
  const [unavailable, setUnavailable] = createSignal(false);
  const tilt = createSlider("chess.boardTilt", 22, 34, 42);
  const board = createSlider("chess.boardBrightness", 40, 80);
  const pieces = createSlider("chess.pieceBrightness", 60, 90);
  const pieceSize = createSlider("chess.pieceSize", 60, 100, 110);
  const nightLight = createSlider("chess.nightLight", 0, 20);
  const volume = createSlider("chess.soundVolume", 0, defaultVolume, 100, 1, initialVolume());
  const soundEnabled = createMemo(() => volume.value() > 0 && !!window.AudioContext);
  const sounds = createMemo(() => soundEnabled()
    ? createBoardSounds(() => maxSoundGain * volume.value() / 100)
    : undefined);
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

  function reset() {
    const sliders = [board, pieces, pieceSize, nightLight, tilt, volume, moveTime, analysisTime];
    batch(() => {
      for (const slider of sliders) slider.setValue(slider.fallback);
      setSelected(original);
      setUse3D(false);
      setUnavailable(false);
      setEngine(engines[0]);
      setDifficulty(computer().defaultIndex);
      setHotkeys(defaultHotkeys);
    });
    try {
      for (const slider of sliders) localStorage.removeItem(slider.key);
      for (const key of [colorsKey, styleKey, engineKey, difficultyKey, hotkeysKey, "chess.volume"]) {
        localStorage.removeItem(key);
      }
      setFailed(false);
    } catch (error) {
      console.error("Could not reset settings.", error);
      setFailed(true);
    }
  }

  function selectStyle(enabled: boolean) {
    setUnavailable(false);
    setUse3D(enabled);
    save(styleKey, enabled ? "3D" : "2D");
  }

  function fallback() {
    selectStyle(false);
    setUnavailable(true);
  }

  function Slider(props: { label: string; setting: ReturnType<typeof createSlider>; unit?: string; offset?: number }) {
    const { key, min, max, step, value, setValue } = props.setting;
    const offset = props.offset ?? 0;
    const displayed = () => value() - offset;
    const label = () => displayed() + (props.unit ?? "%");
    return (
      <label class={layout.slider}>
        {props.label}
        <strong>{label()}</strong>
        <input type="range" min={min - offset} max={max - offset} step={step} value={displayed()}
          aria-label={props.label} aria-valuetext={label()}
          onInput={event => setValue(event.currentTarget.valueAsNumber + offset)}
          onChange={() => {
            save(key, String(value()));
            if (props.setting === volume) void sounds()?.play();
          }} />
      </label>
    );
  }

  function ResetSettings() {
    const [confirming, setConfirming] = createSignal(false);
    return (
      <div class={styles.section}>
        <Show when={confirming()} fallback={
          <button onClick={() => setConfirming(true)}>Reset to defaults</button>
        }>
          <div class={layout.pair}>
            <button onClick={() => setConfirming(false)}>Cancel</button>
            <button class={layout.confirm} onClick={() => {
              reset();
              setConfirming(false);
            }}>Confirm</button>
          </div>
        </Show>
      </div>
    );
  }

  function Panel() {
    return (
      <ToolPanel title="Settings">
        <div class={styles.presets} role="group" aria-label="Board colors and style">
          <For each={presets}>{preset => (
            <button aria-label={preset.name} title={preset.name} aria-pressed={selected() === preset}
              onClick={() => {
                setSelected(preset);
                save(colorsKey, preset.name);
              }}>
              <span style={{ "--light": preset.light, "--dark": preset.dark }} />
            </button>
          )}</For>
          <button aria-label="3D board" aria-pressed={use3D()} title={use3D() ? "Switch to 2D" : "Switch to 3D"}
            onClick={() => selectStyle(!use3D())}>
            <span class={styles.mode}>{use3D() ? "3D" : "2D"}</span>
          </button>
        </div>
        <Slider label="Board brightness" setting={board} />
        <Slider label="Piece brightness" setting={pieces} />
        <Slider label="Piece size" setting={pieceSize} offset={10} />
        <Slider label="Night light" setting={nightLight} />
        <Slider label="Board tilt" setting={tilt} unit="°" />
        <Slider label="Sound volume" setting={volume} />
        <section class={styles.section} aria-label="Engine">
          <div class={layout.pair + " " + styles.engines}>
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
          <Slider label="Bot move time" setting={moveTime} unit=" ms" />
          <Slider label="Analysis time" setting={analysisTime} unit=" ms" />
        </section>
        <HotkeyEditor keys={hotkeys()} change={keys => {
          setHotkeys(keys);
          save(hotkeysKey, JSON.stringify(keys));
        }} />
        <ResetSettings />
        <Show when={failed()}><ErrorNotice message="Could not save settings in this browser." /></Show>
      </ToolPanel>
    );
  }

  return {
    engine, hotkeys, analysisMs: analysisTime.value, config, Panel, unavailable, fallback, sounds,
    boardTilt: () => use3D() ? tilt.value() : 0,
    playSearch: () => preset().search,
    endgameSearch: () => computer().endgameSearch,
    pieceBrightness: pieces.value, pieceSize: pieceSize.value, nightLight: nightLight.value,
  };
}
