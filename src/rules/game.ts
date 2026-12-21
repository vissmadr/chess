import type { BoardSquares } from "./board-position.ts";
import { parseFen, repetitionKey, startingFen } from "./fen.ts";
import { isAttacked, legalMoves } from "./moves.ts";
import { findUciMove } from "./notation.ts";
import { advance, kingSquare, opposite, resetsHalfmoveClock } from "./position.ts";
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
  return play(game, move);
}

export function applyUciMove(game: Game, text: string) {
  return play(game, findUciMove(game, text));
}

function play(game: Game, move: LegalMove | undefined) {
  return move ? evaluate(advance(game.position, move), game, move) : null;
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
    if (resetsHalfmoveClock(position, move)) continue;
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
