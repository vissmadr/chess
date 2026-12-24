import { applyMove, colorOf, createGame, pieceAt } from "./rules/index.ts";
import type { Color, Game } from "./rules/index.ts";

type Drill = Readonly<{
  group: "Checkmates" | "Pawn endgames" | "Rook endgames" | "Minor piece endgames";
  name: string;
  goal: "Checkmate" | "Win" | "Draw or win";
  // FEN placements with the trainee playing White and moving first.
  positions: readonly [string, string, string, string, string];
}>;

export const drills: readonly Drill[] = [
  {
    group: "Checkmates",
    name: "Queen",
    goal: "Checkmate",
    positions: [
      "6k1/8/5K2/8/3Q4/8/8/8",
      "8/8/1k6/8/4Q3/8/8/6K1",
      "8/8/8/4k3/8/8/1K6/6Q1",
      "8/8/5Q2/8/1K6/7k/8/8",
      "8/2Q5/6K1/8/3k4/8/8/8",
    ],
  },
  {
    group: "Checkmates",
    name: "Rook",
    goal: "Checkmate",
    positions: [
      "3k4/8/3K4/8/8/8/8/R7",
      "8/5k2/8/8/2K5/8/8/7R",
      "8/8/8/2k5/8/8/5K2/1R6",
      "8/1R6/8/6k1/8/3K4/8/8",
      "K7/8/8/8/4k3/R7/8/8",
    ],
  },
  {
    group: "Checkmates",
    name: "Two rooks",
    goal: "Checkmate",
    positions: [
      "8/4k3/R7/1R6/8/8/8/7K",
      "8/8/3k4/8/8/8/6K1/RR6",
      "8/8/8/5k2/8/1K6/8/6RR",
      "7K/8/8/8/3k4/8/7R/R7",
      "R7/8/6K1/8/4k3/8/8/7R",
    ],
  },
  {
    group: "Checkmates",
    name: "Two bishops",
    goal: "Checkmate",
    positions: [
      "7k/8/5K2/4BB2/8/8/8/8",
      "1k6/8/3K4/8/2B5/2B5/8/8",
      "8/8/5k2/8/8/2K5/8/2B2B2",
      "8/2B5/8/8/4k3/8/6K1/3B4",
      "K7/8/8/3k4/8/7B/7B/8",
    ],
  },
  {
    group: "Checkmates",
    name: "Bishop and knight",
    goal: "Checkmate",
    positions: [
      "7k/4N3/3B2K1/8/8/8/8/8",
      "2k5/8/2K5/2N5/8/8/8/5B2",
      "8/6k1/8/4K3/8/3N4/8/2B5",
      "8/8/2k5/8/5K2/8/1B6/6N1",
      "8/8/8/4k3/8/1N6/8/K4B2",
    ],
  },
  {
    group: "Pawn endgames",
    name: "King and pawn · Key squares",
    goal: "Win",
    positions: [
      "6k1/4P3/3K4/8/8/8/8/8",
      "4k3/8/4K3/4P3/8/8/8/8",
      "8/3k4/8/2K5/8/2P5/8/8",
      "5k2/8/8/4K3/8/8/5P2/8",
      "8/8/2k5/8/1K6/8/1P6/8",
    ],
  },
  {
    group: "Pawn endgames",
    name: "Defend with opposition",
    goal: "Draw or win",
    positions: [
      "8/8/8/4p3/4k3/8/8/4K3",
      "8/8/2p5/2k5/8/8/1K6/8",
      "8/8/8/5p2/5k2/8/8/4K3",
      "8/8/6p1/6k1/8/8/6K1/8",
      "8/8/8/3pk3/8/3K4/8/8",
    ],
  },
  {
    group: "Pawn endgames",
    name: "Catch the pawn",
    goal: "Draw or win",
    positions: [
      "7k/8/8/1p4K1/8/8/8/8",
      "k7/8/8/8/2K3p1/8/8/8",
      "6k1/8/p7/8/8/6K1/8/8",
      "1k6/8/8/7p/8/8/2K5/8",
      "7k/8/8/8/8/2p2K2/8/8",
    ],
  },
  {
    group: "Pawn endgames",
    name: "Pawn races",
    goal: "Win",
    positions: [
      "7k/8/3P4/8/8/6p1/8/K7",
      "8/7k/P7/8/6p1/8/8/1K6",
      "k7/8/8/5P2/2p5/8/8/7K",
      "8/k7/6P1/8/1p6/8/8/7K",
      "8/7k/8/1P4p1/8/8/8/K7",
    ],
  },
  {
    group: "Rook endgames",
    name: "Lucena",
    goal: "Win",
    positions: [
      "3K4/3P1k2/8/8/8/8/2r5/4R3",
      "2K5/2P1k3/8/8/8/1r6/8/3R4",
      "5K2/3k1P2/8/8/8/8/6r1/4R3",
      "1K6/1P1k4/8/8/8/8/r7/2R5",
      "8/3P2k1/8/3K4/4R3/8/8/3r4",
    ],
  },
  {
    group: "Rook endgames",
    name: "Philidor",
    goal: "Draw or win",
    positions: [
      "8/8/8/8/4pk2/R7/7r/4K3",
      "8/8/8/8/1kp5/7R/r7/2K5",
      "8/8/8/5p2/4k3/1R6/7r/5K2",
      "8/6r1/8/8/3pk3/8/R7/3K4",
      "8/1r6/8/8/5kp1/8/7R/6K1",
    ],
  },
  {
    group: "Rook endgames",
    name: "Rook against a pawn",
    goal: "Win",
    positions: [
      "8/8/8/1k6/1p6/4K3/8/7R",
      "8/8/8/4k3/5p2/8/2K5/R7",
      "8/8/2kp4/8/8/8/6K1/7R",
      "8/8/8/8/5kp1/8/4K3/1R6",
      "8/8/8/8/2k5/1p6/4K3/7R",
    ],
  },
  {
    group: "Minor piece endgames",
    name: "Bishop and rook pawn",
    goal: "Win",
    positions: [
      "k7/8/PK6/8/2B5/8/8/8",
      "7k/8/8/6KP/8/8/7B/8",
      "1k6/8/2K5/P7/8/8/4B3/8",
      "6k1/8/8/5K2/7P/8/8/4B3",
      "8/k7/8/8/1K6/8/P7/3B4",
    ],
  },
  {
    group: "Minor piece endgames",
    name: "Wrong bishop and rook pawn",
    goal: "Draw or win",
    positions: [
      "8/8/8/8/pk6/5b2/8/1K6",
      "8/8/8/4b2p/5k2/8/5K2/8",
      "8/8/b7/8/2k5/p7/8/K7",
      "8/8/8/4b3/6kp/8/8/6K1",
      "8/8/8/p7/2k5/8/2K1b3/8",
    ],
  },
];

export type DrillSession = Readonly<{ drill: Drill; index: number; side: Color }>;

export function drillGame({ drill, index, side }: DrillSession) {
  const placement = drill.positions[index];
  if (!placement) throw new Error("Missing position for " + drill.name);
  if (side === "white") return createGame(placement + " w - - 0 1");
  const reversed = placement.split("/").reverse().join("/").replace(/[a-z]/gi,
    piece => piece === piece.toUpperCase() ? piece.toLowerCase() : piece.toUpperCase());
  return createGame(reversed + " b - - 0 1");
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

function wonEnding(game: Game, side: Color) {
  if (game.position.turn === side) return false;
  const defenders = game.position.squares.flat().filter(piece =>
    piece && colorOf(piece) !== side && piece.toLowerCase() !== "k");
  if (!defenders.length) return safeMajor(game, side);

  // In races and Lucena, check every reply before awarding a promotion.
  const promotion = game.lastMove;
  if (promotion?.promotion !== "q" && promotion?.promotion !== "r") return false;
  if (defenders.length !== 1 || game.moves.some(move => move.capture === promotion.to)) return false;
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

export function drillResult({ drill, side }: DrillSession, game: Game) {
  if (game.result) {
    const success = game.result === "Checkmate" ? game.position.turn !== side : drill.goal === "Draw or win";
    return success ? "Complete" : "Try again";
  }
  if (drill.goal === "Win" && wonEnding(game, side)) return "Complete";
}
