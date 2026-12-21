import { For, Show } from "solid-js";
import type { JSX } from "solid-js";
import type { Color, Game } from "../rules/index.ts";
import { describe } from "./board/piece-art";
import { Icon, PieceIcon } from "./Icon";
import type { material } from "./material";
import styles from "./PlayerStrip.module.css";

export function PlayerStrip(props: {
  color: Color;
  game: Game;
  players: ReturnType<typeof material>;
  playing: boolean;
  completed: Color | undefined;
  children?: JSX.Element;
}) {
  function playerMarker(color: Color) {
    if (!props.playing) return null;
    if (props.completed) {
      return color === props.completed && <span class={styles.result} role="img" aria-label="Line complete">✓</span>;
    }
    const { result, position } = props.game;
    if (!result) {
      return position.turn === color && <span class={styles.dot} role="img" aria-label="To move" />;
    }
    if (result !== "Checkmate") {
      return <span class={styles.result} title={result} aria-label="Draw" role="img">½</span>;
    }
    if (position.turn === color) return null;
    return <span class={styles.result} role="img" aria-label="Winner" title="Checkmate"><Icon name="trophy" /></span>;
  }

  const player = () => props.players[props.color];
  const captures = () => player().captures;
  const label = () => "Captured " + captures().map(describe).join(", ");
  return (
    <div class={styles.strip}>
      <PieceIcon piece={props.color === "white" ? "K" : "k"} />
      <strong class={styles.player}>
        {props.color === "white" ? "White" : "Black"}
        {playerMarker(props.color)}
      </strong>
      <div class={styles.material} hidden={!props.playing || (captures().length === 0 && player().advantage <= 0)}>
        <Show when={captures().length > 0}>
          <span class={styles.captures} role="img" aria-label={label()} title={label()}>
            <For each={captures()}>{piece => <PieceIcon piece={piece} />}</For>
          </span>
        </Show>
        <Show when={player().advantage > 0}>
          <span title="Material advantage">+{player().advantage}</span>
        </Show>
      </div>
      {props.children}
    </div>
  );
}
