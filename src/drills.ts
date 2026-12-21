import { createGame } from "./rules/index.ts";
import type { Color, Game } from "./rules/index.ts";

type Drill = Readonly<{
  group: "Checkmates" | "Pawn endgames" | "Rook endgames" | "Minor piece endgames";
  name: string;
  goal: "Checkmate" | "Win" | "Draw or win";
  hint: string;
  // FEN placements with the trainee playing White and moving first.
  positions: readonly [string, string, string, string, string];
}>;

export const drills: readonly Drill[] = [
  {
    group: "Checkmates",
    name: "Queen",
    goal: "Checkmate",
    hint: "Keep the queen a knight’s move from the enemy king to restrict it. At the edge, leave an escape square while your king approaches.",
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
    hint: "Cut off a rank or file. Bring your king across from theirs, then check with the rook to force the king back.",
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
    hint: "Build a ladder. One rook holds the barrier while the other checks. Switch wings when the king attacks a rook.",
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
    hint: "Use adjacent diagonals to fence the enemy king in. Advance your king with the bishops and cover the escape squares beside a corner.",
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
    hint: "Aim for a corner the bishop controls. Use your king to block the center and the knight to cover the opposite color along the edge.",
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
    hint: "If the king blocks promotion, lead with your own king. For a pawn on your fourth rank or earlier, aim two ranks ahead on its file or a neighboring file.",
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
    hint: "Stay in front of the pawn. Meet the attacking king head-on with one square between the kings and your opponent to move.",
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
    hint: "Imagine a square from the pawn to its promotion rank. Step inside it now, then take the shortest diagonal route to intercept.",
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
    hint: "Count moves to promotion on both sides. Look for a promotion with check or a queen move that stops the other pawn.",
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
    hint: "Drive the defending king away. Build a bridge with your rook on your fourth rank so it can block checks as your king steps out.",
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
    hint: "Keep your king in front of the pawn. Guard your third rank with the rook until the pawn advances there, then check from behind.",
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
    hint: "Get the rook behind the pawn or cut off its king. Bring your own king over before taking the pawn so you keep the rook.",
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
    hint: "Your bishop controls the promotion corner. Use it to drive the king out, then escort the pawn with your king.",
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
    hint: "Reach the promotion corner. The bishop cannot attack it, so stay there or return as soon as the king forces you out.",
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

export function drillResult({ drill, side }: DrillSession, game: Game) {
  if (!game.result) return;
  const success = game.result === "Checkmate" ? game.position.turn !== side : drill.goal === "Draw or win";
  return success ? "Complete" : "Try again";
}
