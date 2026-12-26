import { colorOf, createGame, drawClaim, pieceAt, toFen, writeSquare } from "../rules/index.ts";
import type { BoardSquares, Game } from "../rules/index.ts";
import type { Drill } from "./catalog.ts";

export type DrillSession = Readonly<{ drill: Drill; index: number; variant: number }>;

export function drillPosition({ drill, index }: DrillSession) {
  const position = drill.positions[index];
  if (!position) throw new Error("Missing position for " + drill.name);
  return position;
}

// Only reflection across the files preserves pawn direction and promotion ranks.
// Without pawns or castling rights all eight symmetries preserve the game.
export function variantCount(placement: string) {
  return /[pP]/.test(placement) ? 2 : 8;
}

function randomOrder(count: number) {
  const remaining: number[] = [];
  let previous: number | undefined;
  return () => {
    if (!remaining.length) {
      for (let i = 0; i < count; i++) remaining.push(i);
    }
    const choices = remaining.length > 1 ? remaining.filter(i => i !== previous) : remaining;
    const next = choices[Math.floor(Math.random() * choices.length)];
    if (next === undefined) throw new Error("Empty endgame selection.");
    remaining.splice(remaining.indexOf(next), 1);
    previous = next;
    return next;
  };
}

export function createDrillPicker() {
  const topics = new Map<Drill, () => DrillSession>();
  return (drill: Drill) => {
    let pick = topics.get(drill);
    if (!pick) {
      const position = randomOrder(drill.positions.length);
      const variants = drill.positions.map(item => randomOrder(variantCount(item.placement)));
      pick = () => {
        const index = position();
        const variant = variants[index];
        if (!variant) throw new Error("Missing endgame variants.");
        return { drill, index, variant: variant() };
      };
      topics.set(drill, pick);
    }
    return pick();
  };
}

function transform(square: number, variant: number) {
  let row = Math.floor(square / 8);
  let file = square % 8;
  if (variant & 4) [row, file] = [file, row];
  if (variant & 2) row = 7 - row;
  if (variant & 1) file = 7 - file;
  return row * 8 + file;
}

export function drillGame(selection: DrillSession) {
  const { placement } = drillPosition(selection);
  const { variant } = selection;
  if (!Number.isInteger(variant) || variant < 0 || variant >= variantCount(placement)) {
    throw new Error("Invalid endgame variant.");
  }
  const game = createGame(placement + " w - - 0 1");
  if (variant === 0) return game;
  const squares: [...BoardSquares] = [...game.position.squares];
  for (const [square, piece] of game.position.squares.flat().entries()) {
    const target = transform(square, variant);
    if (pieceAt(squares, target) !== piece) writeSquare(squares, target, piece);
  }
  return createGame(toFen({ ...game.position, squares }));
}

function wonEnding(game: Game, forcedMate: boolean) {
  if (game.position.turn !== "black" || drawClaim(game)) return false;
  const board = game.position.squares.flat();
  const bareKing = board.every(piece => !piece || piece === "k" || colorOf(piece) === "white");
  if (bareKing) {
    return board.some((piece, square) => (piece === "Q" || piece === "R")
      && !game.moves.some(move => move.capture === square));
  }
  const promotion = game.lastMove;
  return forcedMate && (promotion?.promotion === "q" || promotion?.promotion === "r")
    && !game.moves.some(move => move.capture === promotion.to);
}

function practicedDefense(game: Game) {
  // The fullmove counter advances after Black replies.
  const whiteMoves = game.position.turn === "black" ? game.position.fullmove : game.position.fullmove - 1n;
  return whiteMoves >= 8n;
}

function loneKingResult(game: Game, defending: boolean) {
  const board = game.position.squares.flat();
  if (board.some(piece => piece && piece !== "K" && colorOf(piece) === "white")) return;

  if (game.position.turn === "white") {
    const safeMajor = board.some((piece, square) => (piece === "q" || piece === "r")
      && !game.moves.some(move => move.capture === square));
    if (safeMajor && !drawClaim(game)) return "Try again";
  }

  if (!defending || !practicedDefense(game)) return;

  // A lone king in the promotion corner holds against a rook pawn and a wrong-colored bishop.
  const pawn = board.indexOf("p");
  if (pawn < 0 || (pawn % 8 !== 0 && pawn % 8 !== 7)) return;
  const corner = 56 + pawn % 8;
  if (board[corner] !== "K") return;
  const bishop = board.indexOf("b");
  if (board.some((piece, square) => piece && piece !== "K" && piece !== "k"
    && square !== pawn && square !== bishop)) return;
  if (bishop < 0 || squareColor(bishop) !== squareColor(corner)) return "Complete";
}

function squareColor(square: number) {
  return (Math.floor(square / 8) + square % 8) % 2;
}

export function drillResult(selection: DrillSession, game: Game, forcedMate = false) {
  const { goal } = drillPosition(selection);
  if (game.result) {
    const success = game.result === "Checkmate" ? game.position.turn === "black" : goal === "Draw or win";
    return success ? "Complete" : "Try again";
  }
  if (goal === "Win" && wonEnding(game, forcedMate)) return "Complete";
  return loneKingResult(game, goal === "Draw or win");
}

export function heldDraw(selection: DrillSession, game: Game, reply: Game, score: number | undefined) {
  return drillPosition(selection).goal === "Draw or win" && game.position.turn === "black"
    && practicedDefense(game) && score !== undefined && score <= 25
    && !reply.result && !reply.lastMove?.promotion && loneKingResult(reply, true) !== "Try again";
}
