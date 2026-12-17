import { For, Index } from "solid-js";

import type { BoardSquares, Piece } from "./board-position";
import styles from "./Board.module.css";

const files = ["a", "b", "c", "d", "e", "f", "g", "h"];

const pieces = {
  P: { glyph: "♟", label: "White pawn", isWhite: true },
  N: { glyph: "♞", label: "White knight", isWhite: true },
  B: { glyph: "♝", label: "White bishop", isWhite: true },
  R: { glyph: "♜", label: "White rook", isWhite: true },
  Q: { glyph: "♛", label: "White queen", isWhite: true },
  K: { glyph: "♚", label: "White king", isWhite: true },
  p: { glyph: "♟", label: "Black pawn", isWhite: false },
  n: { glyph: "♞", label: "Black knight", isWhite: false },
  b: { glyph: "♝", label: "Black bishop", isWhite: false },
  r: { glyph: "♜", label: "Black rook", isWhite: false },
  q: { glyph: "♛", label: "Black queen", isWhite: false },
  k: { glyph: "♚", label: "Black king", isWhite: false },
} satisfies Record<Piece, { glyph: string; label: string; isWhite: boolean }>;

export function Board(props: { squares: BoardSquares }) {
  return (
    <div class={styles.frame}>
      <table class={styles.board} aria-label="Chessboard">
        <thead>
          <tr>
            <td class={styles.rankHeader} />
            <For each={files}>{(file) => <th scope="col">{file}</th>}</For>
          </tr>
        </thead>
        <tbody>
          <Index each={props.squares}>
            {(rank, rankIndex) => (
              <tr>
                <th scope="row">{props.squares.length - rankIndex}</th>
                <Index each={rank()}>
                  {(square, fileIndex) => {
                    const isLightSquare = (rankIndex + fileIndex) % 2 === 0;
                    const getPiece = () => {
                      const piece = square();
                      return piece === null ? null : pieces[piece];
                    };

                    return (
                      <td class={isLightSquare ? styles.light : styles.dark}>
                        <div class={styles.square}>
                          <span class={styles.label}>{getPiece()?.label ?? "Empty"}</span>
                          <span
                            class={getPiece()?.isWhite ? styles.whitePiece : styles.blackPiece}
                            aria-hidden="true"
                          >
                            {getPiece()?.glyph}
                          </span>
                        </div>
                      </td>
                    );
                  }}
                </Index>
              </tr>
            )}
          </Index>
        </tbody>
      </table>
    </div>
  );
}
