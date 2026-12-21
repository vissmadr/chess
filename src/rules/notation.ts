import { pieceAt, squareName } from "./board-position.ts";
import type { Game } from "./game.ts";
import type { LegalMove, Move } from "./position.ts";

export function notation(game: Game, move: LegalMove) {
  const piece = pieceAt(game.position.squares, move.from);
  if (!piece) throw new Error("Cannot describe a move from an empty square.");
  if (move.castle) return move.to > move.from ? "O-O" : "O-O-O";
  const origin = squareName(move.from);
  const file = origin.charAt(0);
  const rank = origin.charAt(1);
  let prefix = piece.toUpperCase();
  if (prefix === "P") {
    prefix = move.capture === undefined ? "" : file;
  } else {
    const others = game.moves.filter((other) => other.from !== move.from && other.to === move.to
      && pieceAt(game.position.squares, other.from) === piece);
    if (others.length) {
      const sameFile = others.some((other) => other.from % 8 === move.from % 8);
      const sameRank = others.some((other) => Math.floor(other.from / 8) === Math.floor(move.from / 8));
      prefix += !sameFile ? file : sameRank ? origin : rank;
    }
  }
  const capture = move.capture === undefined ? "" : "x";
  const promotion = move.promotion ? "=" + move.promotion.toUpperCase() : "";
  return prefix + capture + squareName(move.to) + promotion;
}

export function lastMoveText(game: Game): string {
  if (!game.previous || !game.lastMove) return "";
  const suffix = game.result === "Checkmate" ? "#" : game.checkedKing !== null ? "+" : "";
  return notation(game.previous, game.lastMove) + suffix;
}

export function uci(move: Move) {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? "");
}

export function findUciMove(game: Game, text: string) {
  return game.moves.find(move => uci(move) === text);
}
