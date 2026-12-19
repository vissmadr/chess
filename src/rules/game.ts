import { pieceAt, squareName } from "./board-position.ts";
import type { BoardSquares } from "./board-position.ts";
import { parseFen, repetitionKey, startingFen } from "./fen.ts";
import { isAttacked, legalMoves } from "./moves.ts";
import { advance, kingSquare, opposite } from "./position.ts";
import type { LegalMove, Move, Position } from "./position.ts";

type Claim = "Threefold repetition" | "Fifty-move rule";
type DrawClaim = Readonly<{ reason: Claim; intended: LegalMove | null }>;
type Result = Claim | "Checkmate" | "Stalemate" | "Insufficient material" | "Fivefold repetition" | "75-move rule";

export type Game = Readonly<{
  position: Position;
  moves: readonly LegalMove[];
  checkedKing: number | null;
  result: Result | null;
  key: string;
  repetitionCount: number;
  previous: Game | null;
  lastMove: LegalMove | null;
  beforeClaim: Game | null;
}>;

function insufficientMaterial(squares: BoardSquares) {
  let knights = 0;
  let bishopColor: number | null = null;
  for (const [row, rank] of squares.entries()) {
    for (const [file, piece] of rank.entries()) {
      if (!piece) continue;
      const kind = piece.toLowerCase();
      if (kind === "k") continue;
      if (kind === "n") {
        knights++;
        continue;
      }
      if (kind !== "b") return false;
      const color = (row + file) % 2;
      if (bishopColor !== null && bishopColor !== color) return false;
      bishopColor = color;
    }
  }
  return knights === 0 || (knights === 1 && bishopColor === null);
}

function repetitions(previous: Game | null, key: string, halfmoves: number) {
  let game = previous?.previous;
  for (let distance = 2; game && distance <= halfmoves; distance += 2) {
    if (game.key === key) return game.repetitionCount + 1;
    game = game.previous?.previous;
  }
  return 1;
}

function evaluate(position: Position, previous: Game | null, lastMove: LegalMove | null): Game {
  const { squares, turn, halfmoves } = position;
  const king = kingSquare(squares, turn);
  const checkedKing = isAttacked(squares, king, opposite(turn)) ? king : null;
  const moves = legalMoves(position);
  const key = repetitionKey(position, moves);
  const repetitionCount = repetitions(previous, key, halfmoves);
  let result: Result | null = null;
  if (!moves.length) result = checkedKing === null ? "Stalemate" : "Checkmate";
  else if (insufficientMaterial(squares)) result = "Insufficient material";
  else if (repetitionCount >= 5) result = "Fivefold repetition";
  else if (halfmoves >= 150) result = "75-move rule";
  return {
    position, moves: result ? [] : moves, checkedKing, result, key,
    repetitionCount, previous, lastMove, beforeClaim: null,
  };
}

export function createGame(fen = startingFen) {
  return evaluate(parseFen(fen), null, null);
}

export function applyMove(game: Game, request: Move): Game | null {
  const move = game.moves.find(({ from, to, promotion }) =>
    from === request.from && to === request.to && promotion === request.promotion);
  if (!move) return null;
  return evaluate(advance(game.position, move), game, move);
}

function canRepeatOnNextMove(game: Game) {
  // Only past positions with the opponent to move can match the next position.
  let earlier = game.previous;
  for (let distance = 1; earlier && distance <= game.position.halfmoves; distance += 2) {
    if (earlier.repetitionCount >= 2) return true;
    earlier = earlier.previous?.previous ?? null;
  }
  return false;
}

export function drawClaim(game: Game): DrawClaim | null {
  if (game.result) return null;
  const { position } = game;
  if (game.repetitionCount >= 3) return { reason: "Threefold repetition", intended: null };
  if (position.halfmoves >= 100) return { reason: "Fifty-move rule", intended: null };
  // An intended move can complete a claim without being played on the board.
  const canReachFiftyMoves = position.halfmoves === 99;
  const canReachThreefold = position.halfmoves >= 7 && canRepeatOnNextMove(game);
  if (!canReachFiftyMoves && !canReachThreefold) return null;
  for (const move of game.moves) {
    const piece = pieceAt(position.squares, move.from);
    if (!piece) throw new Error("A legal move must start on an occupied square.");
    if (move.capture !== undefined || piece.toLowerCase() === "p") continue;
    if (canReachFiftyMoves) return { reason: "Fifty-move rule", intended: move };
    const next = advance(position, move);
    const key = repetitionKey(next, []);
    if (repetitions(game, key, next.halfmoves) >= 3) {
      return { reason: "Threefold repetition", intended: move };
    }
  }
  return null;
}

export function claimDraw(game: Game): Game | null {
  const claim = drawClaim(game);
  if (!claim) return null;
  return { ...game, result: claim.reason, moves: [], beforeClaim: game };
}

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
