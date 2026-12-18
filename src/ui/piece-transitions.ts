import { boardSize, pieceAt } from "../rules/index.ts";
import type { BoardSquares, Move, Piece } from "../rules/index.ts";

export type PieceFade = {
  square: number;
  piece: Piece;
  startedAt: number;
  from: number;
  to: 0 | 1;
};

export function easeOutRemaining(time: number, startedAt: number, duration: number) {
  if (duration === 0) return 0;
  const progress = Math.min(1, Math.max(0, (time - startedAt) / duration));
  return (1 - progress) ** 3;
}

export function fadeOpacity(fade: PieceFade, time: number, duration: number) {
  return fade.to + (fade.from - fade.to) * easeOutRemaining(time, fade.startedAt, duration);
}

export function updateFades(
  fades: PieceFade[],
  previous: BoardSquares,
  next: BoardSquares,
  time: number,
  duration: number,
  drag: Move | null,
) {
  function fade(square: number, piece: Piece, to: 0 | 1) {
    const active = fades.findIndex(entry => entry.square === square && entry.piece === piece);
    const current = fades[active];
    // Reverse a recent edit from the opacity already on screen.
    const from = current ? fadeOpacity(current, time, duration) : 1 - to;
    if (current) fades.splice(active, 1);
    if (from !== to) fades.push({ square, piece, startedAt: time, from, to });
  }

  for (let square = 0; square < boardSize ** 2; square++) {
    if (square === drag?.from) continue;
    const before = pieceAt(previous, square);
    const after = pieceAt(next, square);
    if (before === after && square !== drag?.to) continue;
    if (before) fade(square, before, 0);
    // The held piece already has a movement animation.
    if (after && square !== drag?.to) fade(square, after, 1);
  }
}
