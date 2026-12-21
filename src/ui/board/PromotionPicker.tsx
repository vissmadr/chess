import { createEffect, For } from "solid-js";
import { boardSize, promotionPiece } from "../../rules/index.ts";
import type { Color, Promotion } from "../../rules/index.ts";
import { Icon, PieceIcon } from "../Icon";
import type { PromotionInput } from "../MoveInput";
import styles from "./Board.module.css";

const promotionChoices: readonly [Promotion, string][] = [
  ["q", "Queen"], ["n", "Knight"], ["r", "Rook"], ["b", "Bishop"],
];

export function PromotionPicker(props: { destination: number; turn: Color; input: PromotionInput }) {
  let queen!: HTMLButtonElement;
  const choice = () => props.input.inputFocused() ? props.input.choice() : undefined;
  createEffect(() => {
    if (!props.input.inputFocused()) queen.focus({ preventScroll: true });
  });

  return (
    <>
      <div class={styles.promotionBackdrop} aria-hidden="true" onClick={props.input.cancel} />
      <div class={styles.promotion} role="group" aria-label="Promote pawn"
        data-bottom={props.destination >= boardSize}
        style={{ left: (props.destination % boardSize) * 100 / boardSize + "%", width: 100 / boardSize + "%" }}>
        <For each={promotionChoices}>{([piece, name]) => (
          <button type="button" aria-label={name} ref={button => { if (piece === "q") queen = button; }}
            data-highlighted={choice() === piece} onClick={() => props.input.choose(piece)}>
            <PieceIcon piece={promotionPiece(props.turn, piece)} />
          </button>
        )}</For>
        <button type="button" class={styles.cancel} aria-label="Cancel promotion" data-highlighted={choice() === "cancel"}
          title="Cancel promotion" onClick={props.input.cancel}>
          <Icon name="cancel" />
        </button>
      </div>
    </>
  );
}
