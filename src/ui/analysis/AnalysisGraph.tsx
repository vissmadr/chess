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

export function AnalysisGraph(props: HistoryProps & { positions: readonly AnalyzedPosition[]; completed: number }) {
  const [hover, setHover] = createSignal<number>();
  const last = () => props.line.length - 1;
  const index = () => Math.min(hover() ?? props.cursor, last());
  const point = () => props.positions[index()];
  const x = (i: number) => 100 * i / last();
  const y = (advantage: number) => 50 - advantage * .44;
  const area = createMemo(() => {
    let start: number | undefined;
    let points = "";
    for (const [i, position] of props.positions.entries()) {
      if (position.advantage === undefined) continue;
      const height = y(position.advantage);
      if (start === undefined) {
        start = i === 0 ? -5 : x(i);
        points = `${start},100 ${start},${height}`;
      }
      points += ` ${x(i)},${height}`;
      if (i === last()) points += ` 105,${height} 105,100`;
    }
    if (start !== undefined) return { start, points };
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
    <div>
      <div class={styles.readout} data-quality={point()?.quality}>
        <strong>{moveLabel(props.line[index()], index())}</strong>
        <Show when={point()?.quality}>{quality => <span>{quality()}</span>}</Show>
        <strong>{point() ? point()?.score : props.completed + " / " + last()}</strong>
      </div>
      <div class={styles.graph}>
        <svg width="100%" height="100%" aria-hidden="true">
          <Show when={area()}>{curve => (
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
              <g class={styles.area}>
                <rect x={curve().start} width={105 - curve().start} height="100" fill="#40474d" />
                <polygon points={curve().points} fill="#f3f2ea" />
              </g>
            </svg>
          )}</Show>
          <line x2="100%" y1="50%" y2="50%" stroke="#8f999f" stroke-dasharray="3 3" />
          <rect class={styles.guide} x={x(index()) + "%"} width="1" height="100%"
            fill="#90999f" opacity={index() === props.cursor ? 0 : 1} />
          <rect class={styles.marker} x={marker()} width="2" height="100%" fill="var(--gold)" transform="translate(-1)" />
          <Index each={props.positions}>{(position, i) => (
            <Show when={position().advantage !== undefined || position().quality === "Book"}>
              <circle cx={x(i) + "%"} cy={y(position().advantage ?? 0) + "%"} data-quality={position().quality}
                r={index() === i ? 5 : last() > 50 ? 2 : 3.5} />
            </Show>
          )}</Index>
        </svg>
        <input ref={range} type="range" min="0"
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
    </div>
  );
}
