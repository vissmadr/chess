import {
  applyMove, applyUciMove, claimDraw, colorOf, createGame, drawClaim, files, pieceAt, squareName, toFen, writeSquare,
} from "../rules/index.ts";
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

export function drillExample(selection: DrillSession): readonly [Game, ...Game[]] {
  const { drill, variant } = selection;
  let game = drillGame(selection);
  const line: [Game, ...Game[]] = [game];
  const { goal, moves } = drillPosition(selection);
  for (const move of moves.split(" ")) {
    const uci = move.replace(/[a-h][1-8]/g, name => {
      const square = (8 - Number(name[1])) * 8 + files.indexOf(name.charAt(0));
      return squareName(transform(square, variant));
    });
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

export function exampleStep(example: readonly Game[], game: Game, cursor: number) {
  // A transposition can have different repetition or fifty-move rights.
  let position: Game | null = game;
  for (let i = cursor; i >= 0; i--) {
    if (!position || example[i]?.key !== position.key) return;
    position = position.previous;
  }
  if (example[cursor]?.beforeClaim) return claimDraw(game);
  const next = example[cursor + 1];
  if (!next?.lastMove) return;
  const step = applyMove(game, next.lastMove);
  if (!step) throw new Error("Invalid endgame continuation.");
  return step;
}

function wonEnding(game: Game, verified: Game | undefined) {
  if (game.position.turn !== "black" || drawClaim(game)) return false;
  const board = game.position.squares.flat();
  const bareKing = board.every(piece => !piece || piece === "k" || colorOf(piece) === "white");
  if (bareKing) {
    return board.some((piece, square) => (piece === "Q" || piece === "R")
      && !game.moves.some(move => move.capture === square));
  }
  const promotion = game.lastMove;
  return game.key === verified?.key && (promotion?.promotion === "q" || promotion?.promotion === "r")
    && !game.moves.some(move => move.capture === promotion.to);
}

export function drillResult(selection: DrillSession, game: Game, verifiedWin?: Game) {
  const { goal } = drillPosition(selection);
  if (game.result) {
    const success = game.result === "Checkmate" ? game.position.turn === "black" : goal === "Draw or win";
    return success ? "Complete" : "Try again";
  }
  if (goal === "Win" && wonEnding(game, verifiedWin)) return "Complete";
}
