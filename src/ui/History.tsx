import { createEffect, For, on, onCleanup, onMount, Show } from "solid-js";
import { lastMoveText } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import type { EvaluatedPosition } from "./evaluation/game-evaluation";
import { MoveGradeIcon } from "./evaluation/MoveGradeIcon";
import { PanelSpinner, useShortcut } from "./ToolPanel";
import { Icon } from "./Icon";
import { shortcutTitle } from "./hotkeys";
import styles from "./GameView.module.css";

export type HistoryProps = {
  line: readonly Game[];
  cursor: number;
  go: (index: number) => void;
};

export function MoveList(props: HistoryProps & {
  evaluation?: readonly EvaluatedPosition[];
  searches?: readonly Game[];
  mainLine?: readonly Game[] | undefined;
}) {
  let list!: HTMLDivElement;

  function reveal() {
    const selected = list.querySelector<HTMLButtonElement>('button[aria-current="true"]');
    if (!selected) {
      list.scrollTop = 0;
      return;
    }
    const style = getComputedStyle(list);
    let padding = parseFloat(style.paddingTop);
    if (props.evaluation) {
      const rowStep = selected.offsetHeight + parseFloat(style.rowGap);
      const available = (list.clientHeight - selected.offsetHeight) / 2;
      padding = Math.min(padding + 2 * rowStep, Math.max(0, available));
    }
    const top = selected.offsetTop - padding;
    const bottom = selected.offsetTop + selected.offsetHeight + padding;
    if (top < list.scrollTop) list.scrollTop = top;
    if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
  }

  onMount(() => {
    const observer = new ResizeObserver(reveal);
    observer.observe(list);
    onCleanup(() => observer.disconnect());
  });

  // Wait for Solid to insert the selected move before measuring.
  createEffect(on(() => props.cursor, () => {
    const frame = requestAnimationFrame(reveal);
    onCleanup(() => cancelAnimationFrame(frame));
  }));

  return (
    <div ref={list} class={styles.moves} role="group" aria-label={props.evaluation ? "Evaluated moves" : "Move history"}>
      <For each={props.line.slice(1)}>
        {(game, index) => {
          const previous = game.previous;
          if (!previous) throw new Error("Missing move history.");
          const { turn, fullmove } = previous.position;
          const ply = () => index() + 1;
          const variation = () => props.mainLine && props.mainLine[ply()] !== game;
          const quality = () => props.evaluation?.[ply()]?.quality;
          const evaluating = () => !quality() && props.searches?.includes(game);
          const status = () => evaluating() ? "Evaluating" : quality() ?? "Pending";
          return (
            <>
              <Show when={turn === "white" || index() === 0}>
                <span>{String(fullmove)}.</span>
                <Show when={turn === "black"}><span>…</span></Show>
              </Show>
              <button data-quality={quality()} data-variation={variation()}
                aria-description={variation() ? "Variation, " + status() : props.evaluation ? status() : undefined}
                aria-current={props.cursor === ply()} onClick={() => props.go(ply())}>
                <Show when={props.evaluation}>
                  <span class={styles.moveGrade}>
                    <Show when={evaluating()}><PanelSpinner /></Show>
                    <Show when={!evaluating() && quality()}>{grade => <MoveGradeIcon quality={grade()} />}</Show>
                  </span>
                </Show>
                {lastMoveText(game)}
              </button>
            </>
          );
        }}
      </For>
    </div>
  );
}

export function History(props: HistoryProps) {
  const shortcut = useShortcut();
  const last = () => props.line.length - 1;

  return (
    <>
      <MoveList {...props} />
      <div class={styles.row}>
        <button aria-label="First position" disabled={!props.cursor} onClick={() => props.go(0)}><Icon name="first" /></button>
        <button aria-label="Previous move" aria-keyshortcuts={shortcut("Previous move")}
          title={shortcutTitle("Previous move", shortcut("Previous move"))}
          disabled={!props.cursor} onClick={() => props.go(props.cursor - 1)}><Icon name="previous" /></button>
        <button aria-label="Next move" aria-keyshortcuts={shortcut("Next move")}
          title={shortcutTitle("Next move", shortcut("Next move"))}
          disabled={props.cursor === last()} onClick={() => props.go(props.cursor + 1)}><Icon name="next" /></button>
        <button aria-label="Last position" disabled={props.cursor === last()} onClick={() => props.go(last())}><Icon name="last" /></button>
      </div>
    </>
  );
}
