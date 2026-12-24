import { applyUciMove, claimDraw, colorOf, createGame, drawClaim } from "../rules/index.ts";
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

function wonEnding(game: Game, side: Color, verified: Game | undefined) {
  if (game.position.turn === side || drawClaim(game)) return false;
  const board = game.position.squares.flat();
  const bareKing = board.every(piece => !piece || colorOf(piece) === side || piece.toLowerCase() === "k");
  if (bareKing) {
    return board.some((piece, square) => piece && /[qr]/i.test(piece)
      && !game.moves.some(move => move.capture === square));
  }
  const promotion = game.lastMove;
  return game.key === verified?.key && (promotion?.promotion === "q" || promotion?.promotion === "r")
    && !game.moves.some(move => move.capture === promotion.to);
}

export function drillResult(selection: DrillSession, game: Game, verifiedWin?: Game) {
  const { side } = selection;
  const { goal } = drillPosition(selection);
  if (game.result) {
    const success = game.result === "Checkmate" ? game.position.turn !== side : goal === "Draw or win";
    return success ? "Complete" : "Try again";
  }
  if (goal === "Win" && wonEnding(game, side, verifiedWin)) return "Complete";
}
