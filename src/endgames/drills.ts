import { applyMove, applyUciMove, claimDraw, colorOf, createGame, pieceAt } from "../rules/index.ts";
import type { Color, Game } from "../rules/index.ts";
import type { Drill } from "./catalog.ts";

export type DrillSession = Readonly<{ drill: Drill; index: number; side: Color }>;

export function drillPosition({ drill, index }: DrillSession) {
  const position = drill.positions[index];
  if (!position) throw new Error("Missing position for " + drill.name);
  return position;
}

export function drillGame(selection: DrillSession) {
  const { placement } = drillPosition(selection);
  const { side } = selection;
  if (side === "white") return createGame(placement + " w - - 0 1");
  const reversed = placement.split("/").reverse().join("/").replace(/[a-z]/gi,
    piece => piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase());
  return createGame(reversed + " b - - 0 1");
}

export function drillExample(selection: DrillSession): readonly [Game, ...Game[]] {
  const { drill, side } = selection;
  let game = drillGame(selection);
  const line: [Game, ...Game[]] = [game];
  const { goal, moves } = drillPosition(selection);
  for (const move of moves.split(" ")) {
    const uci = side === "white" ? move : move.replace(/[1-8]/g, rank => String(9 - Number(rank)));
    const next = applyUciMove(game, uci);
    if (!next) throw new Error("Invalid example move " + uci + " in " + drill.name);
    game = next;
    line.push(game);
  }
  if (goal === "Draw or win" && !game.result) {
    const draw = claimDraw(game);
    if (!draw) throw new Error("Missing draw in " + drill.name);
    line[line.length - 1] = draw;
  }
  return line;
}

function safeMajor(game: Game, side: Color) {
  return game.position.squares.flat().some((piece, square) => {
    if (!piece || colorOf(piece) !== side) return false;
    const kind = piece.toLowerCase();
    return (kind === "q" || kind === "r") && !game.moves.some(move => move.capture === square);
  });
}

// A queen in front of the pawn blocks it. From behind, it needs a clear
// file and a defending king too far away to protect the promotion square.
function stopsPawn(game: Game, side: Color, queen: number) {
  const { squares } = game.position;
  if (pieceAt(squares, queen) !== (side === "white" ? "Q" : "q")) return false;
  if (game.moves.some(move => move.capture === queen)) return false;
  const board = squares.flat();
  const pawn = board.indexOf(side === "white" ? "p" : "P");
  if (pawn < 0 || pawn % 8 !== queen % 8) return false;
  const step = side === "white" ? 8 : -8;
  if (pawn + step === queen) return true;
  if ((pawn - queen) * step < 0) return false;
  for (let square = queen + step; square !== pawn; square += step) {
    if (board[square]) return false;
  }
  const king = board.indexOf(side === "white" ? "k" : "K");
  const promotionRow = side === "white" ? 7 : 0;
  return Math.abs(Math.floor(king / 8) - promotionRow) >= 3;
}

function wonEnding(game: Game, side: Color, exampleEnd: Game | undefined) {
  if (game.position.turn === side) return false;
  const defenders = game.position.squares.flat().filter(piece =>
    piece && colorOf(piece) !== side && piece.toLowerCase() !== "k");
  if (!defenders.length) return safeMajor(game, side);

  // A tablebase line may finish with other pieces still in play.
  const promotion = game.lastMove;
  if (promotion?.promotion !== "q" && promotion?.promotion !== "r") return false;
  if (game.moves.some(move => move.capture === promotion.to)) return false;
  if (game.key === exampleEnd?.key) return true;
  if (defenders.length !== 1) return false;
  const pawn = defenders[0]?.toLowerCase() === "p";
  return game.moves.every(reply => {
    const next = applyMove(game, reply);
    if (!next || next.result) return false;
    return next.moves.some(move => {
      if (move.capture === undefined && !(pawn && move.from === promotion.to)) return false;
      const ending = applyMove(next, move);
      if (!ending) return false;
      if (ending.result) return ending.result === "Checkmate";
      return move.capture !== undefined ? safeMajor(ending, side) : stopsPawn(ending, side, move.to);
    });
  });
}

export function drillResult(selection: DrillSession, game: Game, exampleEnd?: Game) {
  const { side } = selection;
  const { goal } = drillPosition(selection);
  if (game.result) {
    const success = game.result === "Checkmate" ? game.position.turn !== side : goal === "Draw or win";
    return success ? "Complete" : "Try again";
  }
  if (goal === "Win" && wonEnding(game, side, exampleEnd)) return "Complete";
}
