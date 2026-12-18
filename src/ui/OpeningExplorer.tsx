import { createEffect, createMemo, For, onCleanup, Show } from "solid-js";
import { gameCount, openingName } from "../openings/index.ts";
import type { OpeningBook, OpeningMove } from "../openings/index.ts";
import { createGame, notation, uci } from "../rules/index.ts";
import type { Game, Move } from "../rules/index.ts";
import { Icon } from "./Icon";
import styles from "./Openings.module.css";

const startingKey = createGame().key;

function statistics(move: OpeningMove, total: number) {
  const count = gameCount(move);
  if (!count) return "No recorded games";
  const percent = 100 * count / total;
  const share = percent < .1 ? "<0.1%" : percent.toFixed(1) + "%";
  const games = count === 1 ? "1 game" : count.toLocaleString() + " games";
  return `${games} (${share}), ${move.white} White wins, ${move.draws} draws, ${move.black} Black wins`;
}

export function OpeningExplorer(props: {
  book: OpeningBook;
  game: Game;
  play: (move: Move) => boolean;
  preview: (move: Move | undefined) => void;
  cursor: number;
  last: number;
  go: (index: number) => void;
}) {
  const entries = createMemo(() => {
    const current = props.game;
    if (current.result) return [];
    const moves = new Map(current.moves.map(move => [uci(move), move]));
    return (props.book.positions.get(current.key)?.moves ?? []).map(row => {
      const move = moves.get(row.uci);
      if (!move) throw new Error("Illegal opening move " + row.uci);
      return { row, move, san: notation(current, move) };
    });
  });
  const total = createMemo(() => entries().reduce((sum, entry) => sum + gameCount(entry.row), 0));
  const heading = () => props.game.key === startingKey ? "Starting position" : openingName(props.book, props.game);

  let list: HTMLDivElement | undefined;
  createEffect(() => {
    if (entries().length && list) list.scrollTop = 0;
    onCleanup(() => props.preview(undefined));
  });

  return (
    <div class={styles.explorer}>
      <div class={styles.heading}>
        <strong>{heading() ?? "Continuations"}</strong>
        <button aria-label="Previous opening move" disabled={!props.cursor} onClick={() => props.go(props.cursor - 1)}>
          <Icon name="previous" />
        </button>
        <button aria-label="Next opening move" disabled={props.cursor === props.last} onClick={() => props.go(props.cursor + 1)}>
          <Icon name="next" />
        </button>
      </div>
      <Show when={entries().length} fallback={<small>No recorded continuations</small>}>
        <div class={styles.columns}>
          <span>Move</span><span>Games</span><span>White · Draw · Black</span>
        </div>
        <div ref={list} class={styles.list} role="group" aria-label="Opening continuations">
          <For each={entries()}>{({ row, move, san }) => {
            const count = gameCount(row);
            const label = san + (row.book ? " · Book" : "") + " · " + statistics(row, total());
            return (
              <button class={styles.columns} title={label} aria-label={label}
                onMouseEnter={() => props.preview(move)} onMouseLeave={() => props.preview(undefined)}
                onFocus={() => props.preview(move)} onBlur={() => props.preview(undefined)}
                onClick={() => props.play(move)}>
                <span data-book={row.book}>{san}</span>
                <span>{count ? count.toLocaleString() : "—"}</span>
                <Show when={count} fallback={<span>—</span>}>
                  <span class={styles.results}>
                    <For each={[row.white, row.draws, row.black]}>{value => {
                      const percent = 100 * value / count;
                      return <span style={{ width: percent + "%" }}>{percent >= 20 ? Math.round(percent) + "%" : ""}</span>;
                    }}</For>
                  </span>
                </Show>
              </button>
            );
          }}</For>
        </div>
      </Show>
    </div>
  );
}
