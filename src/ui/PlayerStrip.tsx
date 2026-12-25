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
  bot: boolean;
  canToggle: boolean;
  onToggle: () => void;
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
      const active = position.turn === color;
      return <span class={styles.dot} data-active={active}
        role="img" aria-label="To move" aria-hidden={!active} />;
    }
    if (result !== "Checkmate") {
      return <span class={styles.result} title={result} aria-label="Draw" role="img">½</span>;
    }
    if (position.turn === color) return null;
    return <span class={styles.result} role="img" aria-label="Winner" title="Checkmate"><Icon name="trophy" /></span>;
  }

  const side = () => props.color === "white" ? "White" : "Black";
  const name = () => props.bot ? "Bot" : "User";
  const player = () => props.players[props.color];
  const captures = () => player().captures;
  const label = () => "Captured " + captures().map(describe).join(", ");
  return (
    <div class={styles.strip}>
      <button class={styles.player} disabled={!props.canToggle} onClick={props.onToggle}
        aria-label={side() + " player: " + name()}>
        <PieceIcon piece={props.color === "white" ? "K" : "k"} />
        <span>{name()}</span>
      </button>
      <span class={styles.marker}>{playerMarker(props.color)}</span>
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
