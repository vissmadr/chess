import { files, pieceAt, squareName } from "./board-position.ts";
import type { BoardSquares, Piece, Rank } from "./board-position.ts";
import { isAttacked } from "./moves.ts";
import { castles, colorOf, kingSquare, opposite } from "./position.ts";
import type { Color, LegalMove, Position } from "./position.ts";

export const startingFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function isPiece(value: string): value is Piece {
  return /^[prnbqkPRNBQK]$/.test(value);
}

function isRank(row: (Piece | null)[]): row is [...Rank] {
  return row.length === 8;
}

function isBoard(rows: Rank[]): rows is [...BoardSquares] {
  return rows.length === 8;
}

function readRank(text: string, row: number): Rank {
  const rank: (Piece | null)[] = [];
  if (/\d\d/.test(text)) throw new Error("FEN cannot contain consecutive empty counts.");
  for (const token of text) {
    if (isPiece(token)) {
      if ((row === 0 || row === 7) && token.toLowerCase() === "p") {
        throw new Error("FEN cannot place a pawn on the first or last rank.");
      }
      rank.push(token);
    } else if (/^[1-8]$/.test(token)) {
      for (let i = 0; i < Number(token); i++) rank.push(null);
    } else {
      throw new Error(`Invalid FEN piece or empty count "${token}".`);
    }
  }
  if (!isRank(rank)) throw new Error(`FEN rank ${8 - row} must have eight squares.`);
  return rank;
}

function readEnPassant(text: string, turn: Color, squares: BoardSquares, halfmoves: number) {
  if (text === "-") return null;
  const white = turn === "white";
  if (!/^[a-h][36]$/.test(text) || text.charAt(1) !== (white ? "6" : "3")) {
    throw new Error("Invalid FEN en passant square for this turn.");
  }
  const target = (white ? 16 : 40) + files.indexOf(text.charAt(0));
  const step = white ? 8 : -8;
  if (halfmoves || pieceAt(squares, target) || pieceAt(squares, target - step)
    || pieceAt(squares, target + step) !== (white ? "p" : "P")) {
    throw new Error("FEN en passant square requires a matching double pawn move.");
  }
  return target;
}

function validateMaterial(squares: BoardSquares, color: Color) {
  let kings = 0;
  let pawns = 0;
  let pieces = 0;
  for (const rank of squares) {
    for (const piece of rank) {
      if (!piece || colorOf(piece) !== color) continue;
      pieces++;
      if (piece.toLowerCase() === "k") kings++;
      if (piece.toLowerCase() === "p") pawns++;
    }
  }
  if (kings !== 1) throw new Error(`FEN must have exactly one ${color} king.`);
  if (pieces > 16 || pawns > 8) throw new Error(`FEN has too many ${color} pieces or pawns.`);
}

export function parseFen(fen: string): Position {
  const fields = fen.trim().split(/\s+/);
  const [board, side, rights, target, half, full] = fields;
  if (fields.length !== 6 || !board || !rights || !target || !half || !full) {
    throw new Error("FEN must contain six fields.");
  }
  const squares = board.split("/").map(readRank);
  if (!isBoard(squares)) throw new Error("FEN must have eight ranks.");
  validateMaterial(squares, "white");
  validateMaterial(squares, "black");
  if (side !== "w" && side !== "b") throw new Error("FEN turn must be w or b.");
  const turn = side === "w" ? "white" : "black";
  if (isAttacked(squares, kingSquare(squares, opposite(turn)), turn)) {
    throw new Error("The side that just moved cannot be in check.");
  }
  if (rights !== "-" && !/^K?Q?k?q?$/.test(rights)) throw new Error("Invalid FEN castling rights.");
  const castling = rights === "-" ? "" : rights;
  for (const { right, king, rook } of castles) {
    if (!castling.includes(right)) continue;
    const white = right === right.toUpperCase();
    if (pieceAt(squares, king) !== (white ? "K" : "k") || pieceAt(squares, rook) !== (white ? "R" : "r")) {
      throw new Error(`FEN castling right ${right} requires a king and rook on their home squares.`);
    }
  }
  const halfmoves = Number(half);
  if (!/^\d+$/.test(half) || !Number.isSafeInteger(halfmoves)) throw new Error("Invalid FEN halfmove clock.");
  if (!/^\d*[1-9]\d*$/.test(full)) throw new Error("FEN fullmove number must be a positive integer.");
  const fullmove = BigInt(full);
  const enPassant = readEnPassant(target, turn, squares, halfmoves);
  return { squares, turn, castling, enPassant, halfmoves, fullmove };
}

function writeRank(rank: Rank) {
  let text = "";
  let empty = 0;
  for (const piece of rank) {
    if (!piece) {
      empty++;
      continue;
    }
    if (empty) text += empty;
    text += piece;
    empty = 0;
  }
  return empty ? text + empty : text;
}

function fields(position: Position, target: number | null) {
  const board = position.squares.map(writeRank).join("/");
  const side = position.turn === "white" ? "w" : "b";
  return `${board} ${side} ${position.castling || "-"} ${target === null ? "-" : squareName(target)}`;
}

export function toFen(position: Position, legalMoves?: readonly LegalMove[]) {
  // When legal moves are supplied, include only an en passant target that can be used.
  const positionFields = legalMoves ? repetitionKey(position, legalMoves) : fields(position, position.enPassant);
  return `${positionFields} ${position.halfmoves} ${position.fullmove}`;
}

export function repetitionKey(position: Position, moves: readonly LegalMove[]) {
  // A double step only changes repetition rights when en passant is legal.
  const canCapture = position.enPassant !== null
    && moves.some((move) => move.capture !== undefined && move.capture !== move.to);
  return fields(position, canCapture ? position.enPassant : null);
}
