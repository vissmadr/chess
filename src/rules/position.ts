import { pieceAt } from "../board-position.ts";
import type { BoardSquares, Piece, Rank } from "../board-position.ts";

export type Color = "white" | "black";
export type Position = Readonly<{
  squares: BoardSquares;
  turn: Color;
  castling: string;
  enPassant: number | null;
  halfmoves: number;
  fullmove: bigint;
}>;

export const promotions = ["q", "r", "b", "n"] as const;
export type Promotion = typeof promotions[number];
export type Move = Readonly<{
  from: number;
  to: number;
  promotion?: Promotion;
}>;

export type LegalMove = Move & Readonly<{
  capture?: number;
  castle?: Castle;
}>;

export const castles = [
  { right: "K", king: 60, rook: 63, destination: 62, through: 61 },
  { right: "Q", king: 60, rook: 56, destination: 58, through: 59 },
  { right: "k", king: 4, rook: 7, destination: 6, through: 5 },
  { right: "q", king: 4, rook: 0, destination: 2, through: 3 },
] as const;
type Castle = typeof castles[number];

export function opposite(color: Color) {
  return color === "white" ? "black" : "white";
}

export function colorOf(piece: Piece): Color {
  const isUppercase = piece >= "A" && piece <= "Z";
  return isUppercase ? "white" : "black";
}

export function promotionPiece(color: Color, promotion: Promotion): Piece {
  const whitePieces = { q: "Q", r: "R", b: "B", n: "N" } as const;
  return color === "white" ? whitePieces[promotion] : promotion;
}

export function kingSquare(squares: BoardSquares, color: Color) {
  const king = color === "white" ? "K" : "k";
  for (const [row, rank] of squares.entries()) {
    const file = rank.indexOf(king);
    if (file !== -1) return row * 8 + file;
  }
  throw new Error(`Missing ${color} king.`);
}

export function movedSquares(position: Position, move: LegalMove): BoardSquares {
  const { squares, turn } = position;
  const { from, to, promotion, capture, castle } = move;
  const piece = pieceAt(squares, from);
  if (!piece) throw new Error(`Missing piece at ${from}.`);
  const next: [...BoardSquares] = [...squares];

  function put(index: number, value: Piece | null) {
    const row = Math.floor(index / 8);
    const rank = next[row];
    if (!rank) throw new Error(`Invalid square index ${index}.`);
    const changed: [...Rank] = [...rank];
    changed[index % 8] = value;
    next[row] = changed;
  }

  put(from, null);
  put(to, promotion ? promotionPiece(turn, promotion) : piece);
  if (capture !== undefined && capture !== to) put(capture, null);
  if (castle) {
    put(castle.rook, null);
    put(castle.through, turn === "white" ? "R" : "r");
  }
  return next;
}

// Only called with a move generated for this position.
export function advance(position: Position, move: LegalMove): Position {
  const { from, to, capture } = move;
  const pawn = pieceAt(position.squares, from)?.toLowerCase() === "p";
  let castling = position.castling;
  for (const { right, king, rook } of castles) {
    if (from === king || from === rook || to === rook) castling = castling.replace(right, "");
  }
  return {
    squares: movedSquares(position, move),
    turn: opposite(position.turn),
    castling,
    enPassant: pawn && Math.abs(from - to) === 16 ? (from + to) / 2 : null,
    halfmoves: pawn || capture !== undefined ? 0 : position.halfmoves + 1,
    fullmove: position.turn === "black" ? position.fullmove + 1n : position.fullmove,
  };
}
