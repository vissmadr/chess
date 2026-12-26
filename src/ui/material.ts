import { pieceAt } from "../rules/index.ts";
import type { Game, Piece } from "../rules/index.ts";

const values = {
  P: 1, N: 3, B: 3, R: 5, Q: 9, K: 0,
  p: -1, n: -3, b: -3, r: -5, q: -9, k: 0,
};

export function pieceValue(piece: Piece) {
  return Math.abs(values[piece]);
}

const order = "pPnNbBrRqQ";

export function material(game: Game, start: Game) {
  let balance = 0;
  for (const rank of game.position.squares) {
    for (const piece of rank) {
      if (piece) balance += values[piece];
    }
  }

  const captures: Piece[] = [];
  // Puzzle and Analysis starts may have earlier moves outside the displayed line.
  for (let current = game; current !== start && current.previous; current = current.previous) {
    const square = current.lastMove?.capture;
    if (square === undefined) continue;
    const piece = pieceAt(current.previous.position.squares, square);
    if (!piece) throw new Error("Missing captured piece.");
    captures.push(piece);
  }
  captures.sort((a, b) => order.indexOf(a) - order.indexOf(b));

  return {
    white: { captures: captures.filter(piece => values[piece] < 0), advantage: balance },
    black: { captures: captures.filter(piece => values[piece] > 0), advantage: -balance },
  };
}
