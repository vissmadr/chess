import { createUniqueId, For, Show } from "solid-js";
import { colorOf } from "../rules/index.ts";
import type { Piece } from "../rules/index.ts";
import { pieceArtwork } from "./board/piece-art";
import styles from "./PieceList.module.css";

// Draw the farthest piece first, leaving each silhouette visible above the next.
const placements = {
  1: ["translate(0 0)"],
  2: ["translate(27 0) scale(.8)", "translate(-8 16) scale(.84)"],
  3: ["translate(-6 -1) scale(.65)", "translate(41 -1) scale(.65)", "translate(14 31) scale(.72)"],
};

export function Pieces(props: { pieces: readonly [Piece] | readonly [Piece, Piece] | readonly [Piece, Piece, Piece] }) {
  return (
    <svg class={styles.pieces} viewBox="0 0 100 100" aria-hidden="true">
      <For each={props.pieces}>{(piece, index) => {
        const { svg, colors } = pieceArtwork(piece);
        return (
          <g transform={placements[props.pieces.length][index()]} class={colorOf(piece) === "black" ? styles.dark : ""}>
            <For each={svg.layers}>{([body, shade]) => {
              const id = createUniqueId();
              return (
                <>
                  <clipPath id={id}><path d={body} clip-rule="evenodd" /></clipPath>
                  <path d={body} fill={colors.fill} fill-rule="evenodd" />
                  <path d={shade} fill={colors.shade} clip-path={`url(#${id})`} />
                  <path d={body} fill="none" stroke={colors.edge} stroke-width="3.2" stroke-linejoin="round" />
                </>
              );
            }}</For>
            <Show when={svg.detail}>{detail => <path d={detail()} fill={colors.edge} />}</Show>
          </g>
        );
      }}</For>
    </svg>
  );
}
