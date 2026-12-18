import { createEffect, For, onCleanup, onMount, Show } from "solid-js";
import { lastMoveText } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

export function History(props: {
  line: readonly Game[];
  cursor: number;
  go: (index: number) => void;
}) {
  let list!: HTMLDivElement;
  const last = () => props.line.length - 1;
  function revealCurrentMove() {
    if (!props.cursor) {
      list.scrollTop = 0;
      return;
    }
    const button = list.querySelector<HTMLButtonElement>('button[aria-current="true"]');
    if (!button) throw new Error("Missing current move in history.");
    const top = button.offsetTop;
    if (top < list.scrollTop) list.scrollTop = top;
    if (top + button.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = top + button.offsetHeight - list.clientHeight;
    }
  }

  createEffect(revealCurrentMove);
  onMount(() => {
    const observer = new ResizeObserver(revealCurrentMove);
    observer.observe(list);
    onCleanup(() => observer.disconnect());
  });

  return (
    <section class={styles.history} aria-label="Move history">
      <h2><Icon name="moves" /> Moves <small>{props.cursor} / {last()}</small></h2>
      <div class={styles.moves} ref={list}>
        <Show when={!last()}><p>Play a move to start the history.</p></Show>
        <For each={props.line.slice(1)}>
          {(game, index) => {
            const previous = game.previous;
            if (!previous) throw new Error("Missing move history.");
            const { turn, fullmove } = previous.position;
            return (
              <>
                <Show when={turn === "white" || index() === 0}>
                  <span>{String(fullmove)}.</span>
                  <Show when={turn === "black"}><span>…</span></Show>
                </Show>
                <button aria-current={props.cursor === index() + 1} onClick={() => props.go(index() + 1)}>
                  {lastMoveText(game)}
                </button>
              </>
            );
          }}
        </For>
      </div>
      <div class={styles.row}>
        <button aria-label="First position" disabled={!props.cursor} onClick={() => props.go(0)}><Icon name="first" /></button>
        <button aria-label="Previous move" disabled={!props.cursor} onClick={() => props.go(props.cursor - 1)}><Icon name="previous" /></button>
        <button aria-label="Next move" disabled={props.cursor === last()} onClick={() => props.go(props.cursor + 1)}><Icon name="next" /></button>
        <button aria-label="Last position" disabled={props.cursor === last()} onClick={() => props.go(last())}><Icon name="last" /></button>
      </div>
    </section>
  );
}
