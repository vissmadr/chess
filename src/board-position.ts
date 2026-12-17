type WhitePiece = "P" | "N" | "B" | "R" | "Q" | "K";
export type Piece = WhitePiece | Lowercase<WhitePiece>;

type Square = Piece | null;
type Rank = readonly [Square, Square, Square, Square, Square, Square, Square, Square];
export type BoardSquares = readonly [Rank, Rank, Rank, Rank, Rank, Rank, Rank, Rank];

export const files = "abcdefgh";
export const boardSize = files.length;

const emptyRank: Rank = [null, null, null, null, null, null, null, null];

export const startingSquares: BoardSquares = [
  ["r", "n", "b", "q", "k", "b", "n", "r"],
  ["p", "p", "p", "p", "p", "p", "p", "p"],
  emptyRank,
  emptyRank,
  emptyRank,
  emptyRank,
  ["P", "P", "P", "P", "P", "P", "P", "P"],
  ["R", "N", "B", "Q", "K", "B", "N", "R"],
];
