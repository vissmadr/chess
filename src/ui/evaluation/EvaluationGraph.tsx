import { createEffect, createMemo, createSignal, Index, Show } from "solid-js";
import { lastMoveText } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import type { EvaluatedPosition } from "./game-evaluation";
import type { HistoryProps } from "../History";
import styles from "./Evaluation.module.css";

function moveLabel(game: Game | undefined, index: number) {
  if (!index || !game?.previous) return "Start";
  const { turn, fullmove } = game.previous.position;
  return String(fullmove) + (turn === "white" ? ". " : "… ") + lastMoveText(game);
}

export function EvaluationGraph(props: HistoryProps & { positions: readonly EvaluatedPosition[] }) {
  const [hover, setHover] = createSignal<number>();
  const last = () => props.line.length - 1;
  const index = () => Math.min(hover() ?? props.cursor, last());
  const span = () => Math.max(10, last());
  const x = (i: number) => 100 * i / span();
  const rightEdge = (i: number) => i === span() ? 105 : x(i);
  const y = (advantage: number) => 50 - advantage * .44;
  // Close each scored stretch independently so missing results never imply a trend.
  const areas = createMemo(() => {
    const stretches: { start: number; end: number; points: string }[] = [];
    let start: number | undefined;
    let points = "";
    for (const [i, position] of props.positions.entries()) {
      const { advantage } = position;
      if (advantage === undefined) continue;
      const height = y(advantage);
      if (start === undefined) {
        start = i === 0 ? -5 : x(i);
        points = `${start},100 ${start},${height}`;
      }
      points += ` ${x(i)},${height}`;
      if (props.positions[i + 1]?.advantage !== undefined) continue;
      const right = rightEdge(i);
      if (right > start) stretches.push({ start, end: right, points: points + ` ${right},${height} ${right},100` });
      start = undefined;
    }
    return stretches;
  });
  const bookAreas = createMemo(() => {
    const stretches: { start: number; end: number }[] = [];
    let start = 0;
    for (const [i, position] of props.positions.entries()) {
      if (position.quality !== "Book") continue;
      if (props.positions[i - 1]?.quality !== "Book") start = i === 1 ? -5 : x(i - 1);
      if (props.positions[i + 1]?.quality !== "Book") stretches.push({ start, end: rightEdge(i) });
    }
    return stretches;
  });
  const marker = () => x(props.cursor) + "%";

  // The range clamps the value immediately, so extend it first when a move is added.
  let range!: HTMLInputElement;
  createEffect(() => {
    range.max = String(last());
    range.valueAsNumber = props.cursor;
  });

  function describePosition() {
    const current = props.positions[props.cursor];
    return [moveLabel(props.line[props.cursor], props.cursor), current?.quality, current?.score].filter(Boolean).join(", ");
  }

  return (
    <div class={styles.graph}>
      <svg width="100%" height="100%" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
          <Index each={areas()}>{curve => (
            <g class={styles.area}>
              <rect x={curve().start} width={curve().end - curve().start} height="100" fill="#40474d" />
              <polygon points={curve().points} fill="#f3f2ea" />
            </g>
          )}</Index>
          <Index each={bookAreas()}>{area => (
            <rect data-quality="Book" x={area().start} width={area().end - area().start} height="100"
              fill="var(--quality)" fill-opacity=".34" />
          )}</Index>
        </svg>
        <line x2="100%" y1="50%" y2="50%" stroke="#8f999f" stroke-dasharray="3 3" />
        <rect class={styles.guide} x={x(index()) + "%"} width="1" height="100%"
          fill="#90999f" opacity={index() === props.cursor ? 0 : 1} />
        <rect class={styles.marker} x={marker()} width="2" height="100%" fill="var(--gold)" transform="translate(-1)" />
        <Index each={props.line}>{(_, i) => {
          if (i === 0) return null;
          const position = () => props.positions[i];
          return (
            <circle cx={x(i) + "%"} cy={y(position()?.advantage ?? 0) + "%"} data-quality={position()?.quality}
              data-pending={!position()?.quality} r={index() === i ? 5 : last() > 50 ? 2 : 3.5} />
          );
        }}</Index>
      </svg>
      <Show when={!last() && props.positions[0]?.score}>{score => (
        <span role="status">{score()}</span>
      )}</Show>
      {/* Keep the slider track aligned with the plotted moves, allowing for the 12px thumb. */}
      <input hidden={!last()} ref={range} type="range" min="0" style={{ width: `calc((100% - 12px) * ${last() / span()} + 12px)` }}
        aria-label="Game evaluation graph" aria-valuetext={describePosition()}
        onPointerMove={event => {
          if (event.pointerType !== "mouse") return;
          const bounds = event.currentTarget.getBoundingClientRect();
          const fraction = (event.clientX - bounds.left - 6) / (bounds.width - 12);
          setHover(Math.max(0, Math.round(fraction * last())));
        }}
        onPointerLeave={() => setHover(undefined)} onKeyDown={() => setHover(undefined)}
        onInput={event => props.go(event.currentTarget.valueAsNumber)} />
    </div>
  );
}
