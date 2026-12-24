import { pieceAt } from "./board-position.ts";
import type { BoardSquares } from "./board-position.ts";
import { castles, colorOf, kingSquare, movedSquares, opposite, promotions } from "./position.ts";
import type { Color, LegalMove, Position } from "./position.ts";

type Direction = readonly [number, number];
const diagonals: Direction[] = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const straights: Direction[] = [[1, 0], [-1, 0], [0, -1], [0, 1]];
const rays = [...diagonals, ...straights];
const jumps: Direction[] = [[1, 2], [1, -2], [-1, 2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]];

function offset(index: number, x: number, y: number) {
  const file = index % 8 + x;
  const row = Math.floor(index / 8) + y;
  if (file < 0 || file > 7 || row < 0 || row > 7) return null;
  return row * 8 + file;
}

// Trace attacks directly. A pinned piece still attacks squares around the opposing king.
export function isAttacked(squares: BoardSquares, target: number, by: Color) {
  const knight = by === "white" ? "N" : "n";
  for (const [x, y] of jumps) {
    const index = offset(target, x, y);
    if (index !== null && pieceAt(squares, index) === knight) return true;
  }
  for (const [x, y] of rays) {
    const diagonal = x !== 0 && y !== 0;
    let index = offset(target, x, y);
    let adjacent = true;
    while (index !== null) {
      const piece = pieceAt(squares, index);
      if (piece) {
        if (colorOf(piece) !== by) break;
        const kind = piece.toLowerCase();
        if (kind === "q" || kind === (diagonal ? "b" : "r")) return true;
        if (adjacent && kind === "k") return true;
        if (adjacent && diagonal && kind === "p" && y === (by === "white" ? 1 : -1)) return true;
        break;
      }
      adjacent = false;
      index = offset(index, x, y);
    }
  }
  return false;
}

function pawnMoves(position: Position, from: number, moves: LegalMove[]) {
  const { turn, squares, enPassant } = position;
  const step = turn === "white" ? -1 : 1;
  const homeRow = turn === "white" ? 6 : 1;
  function add(move: LegalMove) {
    if (move.to >= 8 && move.to < 56) moves.push(move);
    else for (const promotion of promotions) moves.push({ ...move, promotion });
  }

  const next = from + step * 8;
  if (!pieceAt(squares, next)) {
    add({ from, to: next });
    const double = next + step * 8;
    if (Math.floor(from / 8) === homeRow && !pieceAt(squares, double)) moves.push({ from, to: double });
  }
  for (const file of [-1, 1]) {
    const to = offset(from, file, step);
    if (to === null) continue;
    const target = pieceAt(squares, to);
    if (target && colorOf(target) !== turn) add({ from, to, capture: to });
    if (to === enPassant) moves.push({ from, to, capture: to - step * 8 });
  }
}

function castleMoves(position: Position, from: number, moves: LegalMove[]) {
  const { squares, turn, castling } = position;
  for (const castle of castles) {
    const { king, rook, right, through, destination } = castle;
    if (king !== from || !castling.includes(right)) continue;
    if (pieceAt(squares, through) || pieceAt(squares, destination)) continue;
    if (rook < king && pieceAt(squares, rook + 1)) continue;
    if (isAttacked(squares, through, opposite(turn))) continue;
    moves.push({ from, to: destination, castle });
  }
}

export function moveOptions(position: Position) {
  const { squares, turn } = position;
  const king = kingSquare(squares, turn);
  const opponent = opposite(turn);
  const checkedKing = isAttacked(squares, king, opponent) ? king : null;
  const candidates: LegalMove[] = [];
  for (let from = 0; from < 64; from++) {
    const piece = pieceAt(squares, from);
    if (!piece || colorOf(piece) !== turn) continue;
    const kind = piece.toLowerCase();
    if (kind === "p") {
      pawnMoves(position, from, candidates);
      continue;
    }
    if (kind === "k" && checkedKing === null) castleMoves(position, from, candidates);
    const directions = kind === "n" ? jumps : kind === "b" ? diagonals : kind === "r" ? straights : rays;
    for (const [x, y] of directions) {
      let to = offset(from, x, y);
      while (to !== null) {
        const target = pieceAt(squares, to);
        if (target) {
          if (colorOf(target) !== turn) candidates.push({ from, to, capture: to });
          break;
        }
        candidates.push({ from, to });
        if (kind === "n" || kind === "k") break;
        to = offset(to, x, y);
      }
    }
  }

  const moves = candidates.filter((move) => {
    const target = king === move.from ? move.to : king;
    return !isAttacked(movedSquares(position, move), target, opponent);
  });
  return { moves, checkedKing };
}
