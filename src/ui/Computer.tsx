import { batch, createEffect, createMemo, createSignal, For, onCleanup, untrack } from "solid-js";
import type { ComputerOptions, EngineSearch } from "../engines/types.ts";
import { applyMove, claimDraw } from "../rules/index.ts";
import type { Color, Game } from "../rules/index.ts";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import styles from "./GameView.module.css";

const selfPlayPauseMs = 1000;

export function createComputer(
  options: ComputerOptions,
  game: () => Game,
  canRequest: () => boolean,
  drillReply: () => boolean,
  prepare: () => boolean,
  record: (next: Game) => void,
) {
  const [open, setOpen] = createSignal(false);
  const [difficulty, setDifficulty] = createSignal(options.defaultIndex);
  const preset = createMemo(() => {
    const option = options.presets[difficulty()];
    if (!option) throw new Error("Missing computer difficulty.");
    return option;
  });
  const [automatic, setAutomatic] = createSignal({ white: false, black: false });
  const [once, setOnce] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const searching = createMemo(() => canRequest()
    && (once() || automatic()[game().position.turn] || (drillReply() && !failed())));
  let awaitingReply: Game | undefined;

  function stop() {
    awaitingReply = undefined;
    setOnce(false);
    setAutomatic({ white: false, black: false });
    setFailed(false);
  }

  function manualMove(next: Game) {
    setOnce(false);
    awaitingReply = automatic()[next.position.turn] ? next : undefined;
  }

  function requestMove() {
    if (searching() || !canRequest() || !prepare()) return;
    setFailed(false);
    setOnce(true);
  }

  function toggleSide(color: Color) {
    if (!canRequest() || !prepare()) return;
    setFailed(false);
    setAutomatic(sides => ({ ...sides, [color]: !sides[color] }));
    // Enabling this side takes over any single move already in flight.
    if (color === game().position.turn) setOnce(false);
    if (awaitingReply?.position.turn === color) awaitingReply = undefined;
  }

  async function playTurn(current: Game, search: EngineSearch, signal: AbortSignal) {
    let next: Game | null;
    try {
      const reply = await search(current, signal);
      if (signal.aborted || game() !== current) return;
      next = "claim" in reply ? claimDraw(current) : applyMove(current, reply.move);
      if (!next) throw new Error("The computer returned an illegal reply.");
    } catch (error) {
      if (signal.aborted || game() !== current) return;
      console.error("Chess computer failed.", error);
      stop();
      setFailed(true);
      return;
    }
    batch(() => {
      setOnce(false);
      record(next);
    });
  }

  createEffect(() => {
    if (!searching()) return;
    const current = game();
    const search = preset().search;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const start = () => playTurn(current, search, controller.signal);
    // Pace self-play without restarting a turn when the other side is toggled.
    const sides = untrack(automatic);
    if (!sides.white || !sides.black) {
      void start();
      return;
    }
    const timer = window.setTimeout(start, selfPlayPauseMs);
    onCleanup(() => window.clearTimeout(timer));
  });

  function toggle() {
    if (open()) stop();
    setOpen(!open());
  }

  function Difficulty() {
    return (
      <label class={styles.slider}>
        Difficulty
        <strong>{preset().label}</strong>
        <input type="range" min="0" max={options.presets.length - 1} value={difficulty()}
          aria-label="Difficulty" aria-valuetext={preset().label}
          onInput={event => setDifficulty(event.currentTarget.valueAsNumber)} />
      </label>
    );
  }

  function Panel() {
    return (
      <ToolPanel title="Computer" detail={<PanelSpinner />} enabled={open()} onToggle={toggle}>
        <div class={styles.choices} role="group" aria-busy={searching()} aria-label="Computer moves">
          <button class={failed() ? styles.errorBorder : styles.moveButton}
            disabled={!canRequest() || searching()} onClick={requestMove}>Move</button>
          <For each={["white", "black"] as const}>{side => (
            <button disabled={!canRequest()} aria-pressed={automatic()[side]} onClick={() => toggleSide(side)}>
              {side === "white" ? "AI White" : "AI Black"}
            </button>
          )}</For>
        </div>
        <span class={styles.spoken} role="alert">{failed() ? "Computer unavailable" : ""}</span>
        <Difficulty />
      </ToolPanel>
    );
  }

  return {
    Panel, Difficulty, stop, manualMove, searching, failed,
    active: () => once() || automatic().white || automatic().black,
    retry: () => setFailed(false),
    replied: () => game().previous === awaitingReply,
  };
}
