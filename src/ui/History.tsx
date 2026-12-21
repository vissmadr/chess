import { createEffect, For, onCleanup, Show } from "solid-js";
import { lastMoveText } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import type { AnalyzedPosition } from "./analysis/game-analysis";
import { Icon } from "./Icon";
import { PanelSpinner } from "./ToolPanel";
import styles from "./GameView.module.css";

export type HistoryProps = {
  line: readonly Game[];
  cursor: number;
  go: (index: number) => void;
};

export function MoveList(props: HistoryProps & {
  analysis?: readonly AnalyzedPosition[];
  analyzing?: boolean;
}) {
  let list!: HTMLDivElement;

  function reveal(index: number) {
    // Measure after Solid has inserted the new move into the list.
    const frame = requestAnimationFrame(() => {
      if (!index) {
        list.scrollTop = 0;
        return;
      }
      const selected = list.querySelectorAll("button")[index - 1];
      if (!selected) return;
      const padding = parseFloat(getComputedStyle(list).paddingTop);
      const top = selected.offsetTop - padding;
      const bottom = selected.offsetTop + selected.offsetHeight + padding;
      if (top < list.scrollTop) list.scrollTop = top;
      if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    });
    onCleanup(() => cancelAnimationFrame(frame));
  }

  if (props.analysis) {
    createEffect(() => {
      // Follow progress up to the selected move, then keep that move in view.
      reveal(Math.min(props.cursor, props.line.length - 1));
    });
  }

  return (
    <div ref={list} class={styles.moves} role="group" aria-label={props.analysis ? "Analyzed moves" : "Move history"}>
      <For each={props.line.slice(1)}>
        {(game, index) => {
          const previous = game.previous;
          if (!previous) throw new Error("Missing move history.");
          const { turn, fullmove } = previous.position;
          const ply = () => index() + 1;
          const result = () => props.analysis?.[ply()];
          const busy = () => props.analyzing && ply() === props.line.length - 1;
          return (
            <>
              <Show when={turn === "white" || index() === 0}>
                <span>{String(fullmove)}.</span>
                <Show when={turn === "black"}><span>…</span></Show>
              </Show>
              <button data-side={turn} aria-busy={busy()}
                data-quality={result()?.quality} title={result()?.quality}
                aria-current={props.cursor === ply()} onClick={() => props.go(ply())}>
                {lastMoveText(game)}
                <Show when={props.analysis}>
                  <span class={styles.score}>
                    <PanelSpinner />
                    <Show when={result()}>{position => (
                      <Show when={position().quality !== "Book"} fallback={<small>Book</small>}>
                        <span class={styles.spoken}>{position().quality}</span>
                        <small>{position().score}</small>
                      </Show>
                    )}</Show>
                  </span>
                </Show>
              </button>
            </>
          );
        }}
      </For>
    </div>
  );
}

export function History(props: HistoryProps) {
  const last = () => props.line.length - 1;

  return (
    <>
      <MoveList {...props} />
      <div class={styles.row}>
        <button aria-label="First position" disabled={!props.cursor} onClick={() => props.go(0)}><Icon name="first" /></button>
        <button aria-label="Previous move" aria-keyshortcuts="," title="Previous move (,)"
          disabled={!props.cursor} onClick={() => props.go(props.cursor - 1)}><Icon name="previous" /></button>
        <button aria-label="Next move" aria-keyshortcuts="." title="Next move (.)"
          disabled={props.cursor === last()} onClick={() => props.go(props.cursor + 1)}><Icon name="next" /></button>
        <button aria-label="Last position" disabled={props.cursor === last()} onClick={() => props.go(last())}><Icon name="last" /></button>
      </div>
    </>
  );
}
