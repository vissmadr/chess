import { createEffect, createMemo, createSignal, For, onCleanup } from "solid-js";
import type { SaveResult } from "../progress.ts";
import { boardSize, files } from "../rules/index.ts";
import type { Color } from "../rules/index.ts";
import { coordinateRun } from "./attempts";
import { orient } from "./board/geometry";
import {
  coordinateLabel, crossedOptions, nextTarget, scoreTarget, stopwatch, trainingModes, trainingTargets,
} from "./coordinate-training";
import type { CoordinateAnswer, TargetScore, TrainingMode } from "./coordinate-training";
import styles from "./Coordinates.module.css";
import game from "./GameView.module.css";

const ranks = "12345678";
const feedbackDurationMs = 500;
const answersPerSide = 5;
const squares = Array.from({ length: boardSize ** 2 }, (_, index) => index);

const sides = ["white", "black", "both"] as const;
type SideChoice = typeof sides[number];

export function createCoordinates(save?: SaveResult) {
  const [choice, setChoice] = createSignal<SideChoice>("white");
  const [side, setSide] = createSignal<Color>("white");
  const run = coordinateRun(save);
  window.addEventListener("pagehide", pause);
  onCleanup(() => window.removeEventListener("pagehide", pause));
  const [enabled, setEnabled] = createSignal(false);
  const [showPieces, setShowPieces] = createSignal(false);
  const [largeCoordinates, setLargeCoordinates] = createSignal(false);
  const [mode, setMode] = createSignal<TrainingMode>("Squares");
  const [selectedFiles, setSelectedFiles] = createSignal(files);
  const [selectedRanks, setSelectedRanks] = createSignal(ranks);
  const targets = createMemo(() => trainingTargets(mode(), selectedFiles(), selectedRanks()));
  const [target, setTarget] = createSignal<{ label: string }>();
  const [feedback, setFeedback] = createSignal<CoordinateAnswer>();
  const canAnswer = createMemo(() => target() !== undefined);
  const running = createMemo(() => canAnswer() || feedback() !== undefined);
  const [correct, setCorrect] = createSignal(0);
  const [missed, setMissed] = createSignal(0);
  const [scores, setScores] = createSignal(new Map<string, TargetScore>());
  const [elapsed, setElapsed] = createSignal(0);
  let startedAt = 0;
  let lastPrompt: string | undefined;
  let answersOnSide = 0;

  function tick() {
    setElapsed(performance.now() - startedAt);
  }

  function chooseSide(value: SideChoice) {
    if (value === choice()) return;
    setChoice(value);
    answersOnSide = 0;
    setSide(value === "both" ? "white" : value);
  }

  function switchSide() {
    answersOnSide = 0;
    setSide(current => current === "white" ? "black" : "white");
  }

  function flip() {
    switchSide();
    if (choice() !== "both") setChoice(side());
    if (running()) run.begin(side(), targets().length);
  }

  function prompt() {
    if (choice() === "both" && answersOnSide === answersPerSide) switchSide();
    run.begin(side(), targets().length);
    lastPrompt = nextTarget(targets(), lastPrompt, scores());
    setTarget({ label: lastPrompt });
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
      if (last.clicked !== last.target) prompt();
      setFeedback(undefined);
    }, feedbackDurationMs);
    onCleanup(() => window.clearTimeout(timer));
  });

  function toggleTimer() {
    if (running()) return pause();
    if (!targets().length) return;
    startedAt = performance.now() - elapsed();
    prompt();
  }

  function pause() {
    if (!running()) return;
    tick();
    run.finish();
    setTarget(undefined);
    setFeedback(undefined);
  }

  function reset() {
    pause();
    lastPrompt = undefined;
    answersOnSide = 0;
    if (choice() === "both") setSide("white");
    setElapsed(0);
    setCorrect(0);
    setMissed(0);
    setScores(new Map());
  }

  function close() {
    pause();
    setEnabled(false);
  }

  function answer(index: number) {
    const previous = target()?.label;
    if (previous === undefined) return;
    const clicked = coordinateLabel(mode(), index);
    const hit = clicked === previous;
    run.answer(hit);
    if (choice() === "both") answersOnSide++;
    setScores(current => new Map(current).set(previous, scoreTarget(current.get(previous), hit)));
    setFeedback({ target: previous, clicked });
    if (!hit) {
      setMissed(count => count + 1);
      setTarget(undefined);
      return;
    }
    setCorrect(count => count + 1);
    prompt();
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
        <For each={rows.filter(row => mode() === "Squares" || mode() === row.label)}>{row => (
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

  function HeatMap() {
    return (
      <div class={styles.heatMap} role="group" aria-label="Coordinate heat map">
        <div class={styles.grid}>
          <For each={squares}>{index => {
            const row = Math.floor(index / boardSize);
            const column = index % boardSize;
            const labeled = () => mode() === "Squares" || (mode() === "Files" ? row === boardSize - 1 : column === 0);
            const target = createMemo(() => coordinateLabel(mode(), orient(index, side() === "black")));
            const score = createMemo(() => scores().get(target()));
            const streak = () => score()?.streak ?? 0;
            const description = () => {
              const counts = score();
              if (!counts) return target() + ", untried";
              return target() + ", " + counts.correct + " correct, " + counts.missed + " missed";
            };
            return (
              <span role="img" aria-label={description()} aria-hidden={!labeled()} data-dark={(row + column) % 2 === 1}
                data-active={targets().includes(target())} data-result={score() && (streak() ? "hit" : "miss")}
                style={{ "--strength": Math.min(85, 25 + streak() * 12) + "%" }}>
                {labeled() && target()}
              </span>
            );
          }}</For>
        </div>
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
          <button class={game.primary} disabled={!targets().length} aria-keyshortcuts="S" onClick={toggleTimer}>
            {running() ? "Pause" : elapsed() ? "Resume" : "Start"}
          </button>
          <button disabled={!running() && !elapsed()} onClick={reset}>Reset</button>
        </div>
        <div class={game.choices} role="group" aria-label="Training side">
          <For each={sides}>{item => (
            <button aria-pressed={choice() === item} disabled={running()} onClick={() => chooseSide(item)}>
              {item === "white" ? "White" : item === "black" ? "Black" : "Both"}
            </button>
          )}</For>
        </div>
        <div class={game.choices} role="group" aria-label="Coordinate mode">
          <For each={trainingModes}>{item => (
            <button aria-pressed={mode() === item} disabled={running()} onClick={() => setMode(item)}>
              {item}
            </button>
          )}</For>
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
        <HeatMap />
      </>
    );
  }

  const board = createMemo(() => enabled() ? {
    mode: mode(), showPieces: showPieces(), target: target(), feedback: feedback(), answer,
  } : undefined);
  return { enabled, side, flip, open: () => setEnabled(true), close, toggleTimer, canAnswer, largeCoordinates, board, Controls };
}
