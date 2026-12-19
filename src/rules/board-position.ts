type WhitePiece = "P" | "N" | "B" | "R" | "Q" | "K";
export type Piece = WhitePiece | Lowercase<WhitePiece>;

type Square = Piece | null;
export type Rank = readonly [Square, Square, Square, Square, Square, Square, Square, Square];
export type BoardSquares = readonly [Rank, Rank, Rank, Rank, Rank, Rank, Rank, Rank];

export const files = "abcdefgh";
export const boardSize = files.length;

export function pieceAt(squares: BoardSquares, index: number) {
  const piece = squares[Math.floor(index / boardSize)]?.[index % boardSize];
  if (piece === undefined) throw new Error(`Invalid square index ${index}.`);
  return piece;
}

// Mutate only the caller's shallow board copy. Ranks can be shared with prior positions.
export function writeSquare(squares: [...BoardSquares], index: number, value: Square) {
  const row = Math.floor(index / boardSize);
  const rank = squares[row];
  if (!rank || !Number.isInteger(index)) throw new Error(`Invalid square index ${index}.`);
  const changed: [...Rank] = [...rank];
  changed[index % boardSize] = value;
  squares[row] = changed;
}

export function squareName(index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= boardSize ** 2) {
    throw new Error(`Invalid square index ${index}.`);
  }
  return files.charAt(index % boardSize) + (boardSize - Math.floor(index / boardSize));
}
