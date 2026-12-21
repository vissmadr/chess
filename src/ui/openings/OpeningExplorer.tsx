import { createEffect, createMemo, For, onCleanup, Show } from "solid-js";
import { gameCount, openingHistory, openingName } from "../../openings/index.ts";
import type { OpeningBook, OpeningMove } from "../../openings/index.ts";
import { createGame, notation, uci } from "../../rules/index.ts";
import type { Game, Move } from "../../rules/index.ts";
import { Icon } from "../Icon";
import gameStyles from "../GameView.module.css";
import styles from "./OpeningExplorer.module.css";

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
  canPlay: boolean;
  canNavigate: boolean;
  load: (line: readonly Game[]) => void;
  preview: (move: Move | undefined) => void;
  cursor: number;
  last: number;
  go: (index: number) => void;
}) {
  const lines = props.book.lines;
  const families = [...new Set(lines.map(line => line.family))];

  function select(menu: HTMLSelectElement) {
    const line = lines[Number(menu.value)];
    if (!line) throw new Error("Missing opening line.");
    menu.selectedIndex = 0;
    props.load(openingHistory(line));
  }

  const entries = createMemo(() => {
    const current = props.game;
    const rows = props.book.positions.get(current.key)?.moves;
    if (current.result || !rows?.length) return [];
    const moves = new Map(current.moves.map(move => [uci(move), move]));
    return rows.map(row => {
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
    <div class={styles.explorer} inert={!props.canNavigate}>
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
                disabled={!props.canPlay} onClick={() => props.play(move)}>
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
      <select class={gameStyles.picker} aria-label="Load opening line" onChange={event => select(event.currentTarget)}>
        <option disabled selected>Load line</option>
        <For each={families}>{family => (
          <optgroup label={family}>
            <For each={lines.filter(line => line.family === family)}>{line => (
              <option value={lines.indexOf(line)}>{line.name}</option>
            )}</For>
          </optgroup>
        )}</For>
      </select>
    </div>
  );
}
