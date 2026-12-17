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

export function pieceAt(squares: BoardSquares, index: number) {
  const piece = squares[Math.floor(index / boardSize)]?.[index % boardSize];
  if (piece === undefined) throw new Error(`Invalid square index ${index}.`);
  return piece;
}

export function neighboringSquares(index: number): ReadonlySet<number> {
  if (!Number.isInteger(index) || index < 0 || index >= boardSize ** 2) {
    throw new Error(`Invalid square index ${index}.`);
  }

  const row = Math.floor(index / boardSize);
  const column = index % boardSize;
  const neighbors = new Set<number>();
  const lastRow = Math.min(row + 1, boardSize - 1);
  const lastColumn = Math.min(column + 1, boardSize - 1);
  for (let rank = Math.max(row - 1, 0); rank <= lastRow; rank++) {
    for (let file = Math.max(column - 1, 0); file <= lastColumn; file++) {
      const neighbor = rank * boardSize + file;
      if (neighbor !== index) neighbors.add(neighbor);
    }
  }
  return neighbors;
}

export function movePiece(squares: BoardSquares, from: number, to: number): BoardSquares {
  const originRow = Math.floor(from / boardSize);
  const destinationRow = Math.floor(to / boardSize);
  const originColumn = from % boardSize;
  const destinationColumn = to % boardSize;
  const originRank = squares[originRow];
  const destinationRank = squares[destinationRow];
  const piece = originRank?.[originColumn];
  if (piece === undefined || !originRank) throw new Error(`Invalid square index ${from}.`);
  if (destinationRank?.[destinationColumn] === undefined) throw new Error(`Invalid square index ${to}.`);
  if (piece === null || from === to) return squares;

  const next: [...BoardSquares] = [...squares];
  const origin: [...Rank] = [...originRank];
  const destination: [...Rank] = originRow === destinationRow ? origin : [...destinationRank];
  origin[originColumn] = null;
  destination[destinationColumn] = piece;
  next[originRow] = origin;
  next[destinationRow] = destination;
  return next;
}
