import { createEffect, createMemo, createSignal, Index, Show } from "solid-js";
import { lastMoveText } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import type { AnalyzedPosition } from "./game-analysis";
import type { HistoryProps } from "../History";
import styles from "./Analysis.module.css";

function moveLabel(game: Game | undefined, index: number) {
  if (!index || !game?.previous) return "Start";
  const { turn, fullmove } = game.previous.position;
  return String(fullmove) + (turn === "white" ? ". " : "… ") + lastMoveText(game);
}

export function AnalysisGraph(props: HistoryProps & { positions: readonly AnalyzedPosition[]; lastBook: number }) {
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
      // Join the first evaluation to the neutral point at the end of the book.
      const joinBook = i > 0 && i === props.lastBook && props.positions[i + 1]?.advantage !== undefined;
      const advantage = joinBook ? 0 : position.advantage;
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
          <Show when={props.lastBook > 0}>
            <rect data-quality="Book" x="-5" width={rightEdge(props.lastBook) + 5} height="100"
              fill="var(--quality)" fill-opacity=".34" />
          </Show>
          <Index each={areas()}>{curve => (
            <g class={styles.area}>
              <rect x={curve().start} width={curve().end - curve().start} height="100" fill="#40474d" />
              <polygon points={curve().points} fill="#f3f2ea" />
            </g>
          )}</Index>
        </svg>
        <line x2="100%" y1="50%" y2="50%" stroke="#8f999f" stroke-dasharray="3 3" />
        <rect class={styles.guide} x={x(index()) + "%"} width="1" height="100%"
          fill="#90999f" opacity={index() === props.cursor ? 0 : 1} />
        <rect class={styles.marker} x={marker()} width="2" height="100%" fill="var(--gold)" transform="translate(-1)" />
        <Index each={props.line}>{(_, i) => {
          const position = () => props.positions[i];
          return (
            <Show when={i > 0 || position()?.advantage !== undefined}>
              <circle cx={x(i) + "%"} cy={y(position()?.advantage ?? 0) + "%"} data-quality={position()?.quality}
                data-pending={i > 0 && !position()?.quality} r={index() === i ? 5 : last() > 50 ? 2 : 3.5} />
            </Show>
          );
        }}</Index>
      </svg>
      {/* Keep the slider track aligned with the plotted moves, allowing for the 12px thumb. */}
      <input ref={range} type="range" min="0" style={{ width: `calc((100% - 12px) * ${last() / span()} + 12px)` }}
        aria-label="Game analysis graph" aria-valuetext={describePosition()}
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
