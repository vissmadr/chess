import { createEffect, createMemo, createSignal, For, onCleanup, onMount } from "solid-js";
import { files } from "../rules/index.ts";
import { nextTarget, stopwatch, trainingSquares } from "./coordinate-training";
import type { CoordinateAnswer } from "./coordinate-training";
import styles from "./Coordinates.module.css";
import game from "./GameView.module.css";

const ranks = "12345678";
const feedbackDurationMs = 500;

export function createCoordinates() {
  const [enabled, setEnabled] = createSignal(false);
  const [showPieces, setShowPieces] = createSignal(false);
  const [largeCoordinates, setLargeCoordinates] = createSignal(false);
  const [selectedFiles, setSelectedFiles] = createSignal(files);
  const [selectedRanks, setSelectedRanks] = createSignal(ranks);
  const squares = createMemo(() => trainingSquares(selectedFiles(), selectedRanks()));
  const [target, setTarget] = createSignal<{ square: number }>();
  const [feedback, setFeedback] = createSignal<CoordinateAnswer>();
  const canAnswer = createMemo(() => target() !== undefined);
  const running = createMemo(() => canAnswer() || feedback() !== undefined);
  const [correct, setCorrect] = createSignal(0);
  const [missed, setMissed] = createSignal(0);
  const [elapsed, setElapsed] = createSignal(0);
  let startedAt = 0;

  function tick() {
    setElapsed(performance.now() - startedAt);
  }

  createEffect(() => {
    if (!running()) return;
    const timer = window.setInterval(tick, 100);
    onCleanup(() => window.clearInterval(timer));
  });

  createEffect(() => {
    const last = feedback();
    if (!last) return;
    const timer = window.setTimeout(() => {
      if (last.clicked !== last.target) setTarget({ square: nextTarget(squares(), last.target) });
      setFeedback(undefined);
    }, feedbackDurationMs);
    onCleanup(() => window.clearTimeout(timer));
  });

  function start() {
    startedAt = performance.now() - elapsed();
    setTarget({ square: nextTarget(squares()) });
  }

  function pause() {
    if (!running()) return;
    tick();
    setTarget(undefined);
    setFeedback(undefined);
  }

  function reset() {
    pause();
    setElapsed(0);
    setCorrect(0);
    setMissed(0);
  }

  function close() {
    pause();
    setEnabled(false);
  }

  function answer(clicked: number) {
    const previous = target()?.square;
    if (previous === undefined) return;
    setFeedback({ target: previous, clicked });
    if (clicked !== previous) {
      setMissed(count => count + 1);
      setTarget(undefined);
      return;
    }
    setCorrect(count => count + 1);
    setTarget({ square: nextTarget(squares(), previous) });
  }

  function options(label: string, values: string, selected: () => string, change: (value: string) => void) {
    let row!: HTMLDivElement;
    let drag: { id: number; include: boolean; last: number } | undefined;

    function setIncluded(value: string, include: boolean) {
      const current = selected();
      if (running() || current.includes(value) === include) return;
      change(include ? current + value : current.replace(value, ""));
    }

    function begin(event: PointerEvent, value: string) {
      if (drag || !event.isPrimary || event.button !== 0 || running()) return;
      row.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, include: !selected().includes(value), last: values.indexOf(value) };
      setIncluded(value, drag.include);
    }

    function move(event: PointerEvent) {
      if (!drag || drag.id !== event.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (!row.contains(hit)) {
        drag.last = -1;
        return;
      }
      if (!(hit instanceof HTMLButtonElement)) return;
      const index = values.indexOf(hit.value);
      if (index === drag.last) return;

      // Fast swipes can cross several buttons between pointer events.
      const step = index > drag.last ? 1 : -1;
      const start = drag.last === -1 ? index : drag.last + step;
      for (let i = start; i !== index + step; i += step) {
        setIncluded(values.charAt(i), drag.include);
      }
      drag.last = index;
    }

    function end(event: PointerEvent) {
      if (drag?.id === event.pointerId) drag = undefined;
    }

    return (
      <div ref={row} class={styles.options} role="group" aria-label={label}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        <For each={[...values]}>{value => {
          const included = () => selected().includes(value);
          return (
            <button value={value} aria-pressed={included()} disabled={running()}
              onPointerDown={event => begin(event, value)}
              onClick={event => {
                if (event.detail === 0) setIncluded(value, !included());
              }}>
              {value}
            </button>
          );
        }}</For>
      </div>
    );
  }

  function Controls() {
    let summary!: HTMLDivElement;
    onMount(() => summary.closest("section")?.scrollIntoView({ block: "start" }));
    return (
      <>
        <div class={styles.summary} ref={summary}>
          <div><small>Time</small><strong role="timer">{stopwatch(elapsed())}</strong></div>
          <div><small>Correct</small><strong class={styles.correct}>{correct()}</strong></div>
          <div><small>Missed</small><strong class={styles.missed}>{missed()}</strong></div>
        </div>
        <div class={game.row}>
          <button class={game.primary} disabled={!squares().length} onClick={() => running() ? pause() : start()}>
            {running() ? "Pause" : elapsed() ? "Resume" : "Start"}
          </button>
          <button disabled={!running() && !elapsed()} onClick={reset}>Reset</button>
        </div>
        <div class={styles.selection}>
          {options("Files", files, selectedFiles, setSelectedFiles)}
          {options("Ranks", ranks, selectedRanks, setSelectedRanks)}
        </div>
        <div class={game.checkboxes} role="group" aria-label="Board display">
          <label>
            <input type="checkbox" checked={showPieces()} onChange={event => setShowPieces(event.currentTarget.checked)} />
            Show pieces
          </label>
          <label>
            <input type="checkbox" checked={largeCoordinates()}
              onChange={event => setLargeCoordinates(event.currentTarget.checked)} />
            Large coordinates
          </label>
        </div>
      </>
    );
  }

  const board = createMemo(() => enabled() ? {
    showPieces: showPieces(), target: target(), feedback: feedback(), answer,
  } : undefined);
  return { enabled, open: () => setEnabled(true), close, canAnswer, largeCoordinates, board, Controls };
}
