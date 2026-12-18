import { createEffect, createMemo, createSignal, For, onCleanup } from "solid-js";
import { files } from "../rules/index.ts";
import { crossedOptions, nextTarget, stopwatch, trainingSquares } from "./coordinate-training";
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

  function Selection() {
    const rows = [
      { label: "Files", values: files, selected: selectedFiles, change: setSelectedFiles },
      { label: "Ranks", values: ranks, selected: selectedRanks, change: setSelectedRanks },
    ];
    type Row = typeof rows[number];
    let selection!: HTMLDivElement;
    let drag: { id: number; include: boolean; last: string | null } | undefined;

    function setIncluded(row: Row, value: string, include: boolean) {
      const current = row.selected();
      if (running() || current.includes(value) === include) return;
      row.change(include ? current + value : current.replace(value, ""));
    }

    function begin(event: PointerEvent, row: Row, value: string) {
      if (drag || !event.isPrimary || event.button !== 0 || running()) return;
      selection.setPointerCapture(event.pointerId);
      drag = { id: event.pointerId, include: !row.selected().includes(value), last: value };
      setIncluded(row, value, drag.include);
    }

    function move(event: PointerEvent) {
      if (!drag || drag.id !== event.pointerId) return;
      const hit = document.elementFromPoint(event.clientX, event.clientY);
      if (!selection.contains(hit) || hit === selection) {
        drag.last = null;
        return;
      }
      if (!(hit instanceof HTMLButtonElement) || hit.value === drag.last) return;
      const row = rows.find(row => row.values.includes(hit.value));
      if (!row) return;

      for (const value of crossedOptions(row.values, drag.last, hit.value)) {
        setIncluded(row, value, drag.include);
      }
      drag.last = hit.value;
    }

    function end(event: PointerEvent) {
      if (drag?.id !== event.pointerId) return;
      if (event.type === "pointerup") move(event);
      drag = undefined;
    }

    return (
      <div ref={selection} class={styles.selection}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
        <For each={rows}>{row => (
          <div class={styles.options} role="group" aria-label={row.label}>
            <For each={[...row.values]}>{value => {
              const included = () => row.selected().includes(value);
              return (
                <button value={value} aria-pressed={included()} disabled={running()}
                  onPointerDown={event => begin(event, row, value)}
                  onClick={event => {
                    if (event.detail === 0) setIncluded(row, value, !included());
                  }}>
                  {value}
                </button>
              );
            }}</For>
          </div>
        )}</For>
      </div>
    );
  }

  function Controls() {
    return (
      <>
        <div class={styles.summary}>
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
        <Selection />
        <div class={game.checkboxes} role="group" aria-label="Board display">
          <label>
            <input type="checkbox" checked={showPieces()} onChange={event => setShowPieces(event.currentTarget.checked)} />
            Display pieces
          </label>
          <label>
            <input type="checkbox" checked={largeCoordinates()}
              onChange={event => setLargeCoordinates(event.currentTarget.checked)} />
            Coordinates map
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
