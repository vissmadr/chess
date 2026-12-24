import type { Piece } from "../rules/index.ts";

export const themes = ["Checkmates", "Pawn", "Minor Piece", "Rook", "Queen", "Imbalances"] as const;
export type Theme = typeof themes[number];

// White moves first.
type Example = Readonly<{
  goal: "Checkmate" | "Win" | "Draw or win";
  placement: string;
}>;

export type Drill = Readonly<{
  group: Theme;
  name: string;
  icon: readonly [Piece] | readonly [Piece, Piece] | readonly [Piece, Piece, Piece];
  positions: readonly [Example, ...Example[]];
}>;

export const drills: readonly Drill[] = [
  {
    group: "Checkmates",
    name: "Two Rooks Mate",
    icon: ["R", "R"],
    positions: [
      { goal: "Checkmate", placement: "8/4k3/R7/1R6/8/8/8/7K" },
      { goal: "Checkmate", placement: "8/8/3k4/8/8/8/6K1/RR6" },
      { goal: "Checkmate", placement: "8/8/8/5k2/8/1K6/8/6RR" },
      { goal: "Checkmate", placement: "7K/8/8/8/3k4/8/7R/R7" },
      { goal: "Checkmate", placement: "R7/8/6K1/8/4k3/8/8/7R" },
    ],
  },
  {
    group: "Checkmates",
    name: "Queen Mate",
    icon: ["Q"],
    positions: [
      { goal: "Checkmate", placement: "6k1/8/5K2/8/3Q4/8/8/8" },
      { goal: "Checkmate", placement: "8/8/1k6/8/4Q3/8/8/6K1" },
      { goal: "Checkmate", placement: "8/8/8/4k3/8/8/1K6/6Q1" },
      { goal: "Checkmate", placement: "8/8/5Q2/8/1K6/7k/8/8" },
      { goal: "Checkmate", placement: "8/2Q5/6K1/8/3k4/8/8/8" },
    ],
  },
  {
    group: "Checkmates",
    name: "Rook Mate",
    icon: ["R"],
    positions: [
      { goal: "Checkmate", placement: "3k4/8/3K4/8/8/8/8/R7" },
      { goal: "Checkmate", placement: "8/5k2/8/8/2K5/8/8/7R" },
      { goal: "Checkmate", placement: "8/8/8/2k5/8/8/5K2/1R6" },
      { goal: "Checkmate", placement: "8/1R6/8/6k1/8/3K4/8/8" },
      { goal: "Checkmate", placement: "K7/8/8/8/4k3/R7/8/8" },
    ],
  },
  {
    group: "Checkmates",
    name: "Two Bishops Mate",
    icon: ["B", "B"],
    positions: [
      { goal: "Checkmate", placement: "7k/8/5K2/4BB2/8/8/8/8" },
      { goal: "Checkmate", placement: "1k6/8/3K4/8/2B5/2B5/8/8" },
      { goal: "Checkmate", placement: "8/8/5k2/8/8/2K5/8/2B2B2" },
      { goal: "Checkmate", placement: "8/2B5/8/8/4k3/8/6K1/3B4" },
      { goal: "Checkmate", placement: "K7/8/8/3k4/8/7B/7B/8" },
    ],
  },
  {
    group: "Checkmates",
    name: "Bishop and Knight Mate",
    icon: ["B", "N"],
    positions: [
      { goal: "Checkmate", placement: "7k/4N3/3B2K1/8/8/8/8/8" },
      { goal: "Checkmate", placement: "2k5/8/2K5/2N5/8/8/8/5B2" },
      { goal: "Checkmate", placement: "8/6k1/8/4K3/8/3N4/8/2B5" },
      { goal: "Checkmate", placement: "8/8/2k5/8/5K2/8/1B6/6N1" },
      { goal: "Checkmate", placement: "8/8/8/4k3/8/1N6/8/K4B2" },
    ],
  },
  {
    group: "Checkmates",
    name: "Queen vs Rook",
    icon: ["r", "Q"],
    positions: [
      { goal: "Checkmate", placement: "6k1/3r4/5K2/8/7Q/8/8/8" },
      { goal: "Checkmate", placement: "7k/6r1/5K2/8/8/1Q6/8/8" },
      { goal: "Checkmate", placement: "2k5/2r5/8/3K4/8/8/8/6Q1" },
      { goal: "Checkmate", placement: "8/5k2/4r3/6K1/8/8/2Q5/8" },
      { goal: "Checkmate", placement: "8/8/5rk1/8/8/4Q3/K7/8" },
    ],
  },
  {
    group: "Pawn",
    name: "Winning King and Pawn",
    icon: ["K", "P"],
    positions: [
      { goal: "Win", placement: "8/1k6/8/2PK4/8/8/8/8" },
      { goal: "Win", placement: "4k3/8/4K3/4P3/8/8/8/8" },
      { goal: "Win", placement: "8/4k3/8/P7/1K6/8/8/8" },
      { goal: "Win", placement: "5k2/8/8/4K3/8/8/5P2/8" },
      { goal: "Win", placement: "8/k1P5/2K5/8/8/8/8/8" },
    ],
  },
  {
    group: "Pawn",
    name: "Drawn King and Pawn",
    icon: ["p", "K"],
    positions: [
      { goal: "Draw or win", placement: "8/8/8/4p3/4k3/8/8/4K3" },
      { goal: "Draw or win", placement: "8/8/2p5/2k5/8/8/1K6/8" },
      { goal: "Draw or win", placement: "8/8/8/8/1k6/p7/3K4/8" },
      { goal: "Draw or win", placement: "8/8/6p1/6k1/8/8/6K1/8" },
      { goal: "Draw or win", placement: "8/8/8/3pk3/8/3K4/8/8" },
    ],
  },
  {
    group: "Pawn",
    name: "Intermediate Wins",
    icon: ["p", "P"],
    positions: [
      { goal: "Win", placement: "7k/8/3P4/8/8/6p1/8/K7" },
      { goal: "Win", placement: "8/8/8/8/1Pp2k2/8/3K4/8" },
      { goal: "Win", placement: "8/8/8/3p4/3P4/4K3/8/2k5" },
      { goal: "Win", placement: "8/8/8/8/4K1p1/2P5/3k4/8" },
      { goal: "Win", placement: "8/6k1/8/1P1K4/6p1/8/8/8" },
    ],
  },
  {
    group: "Pawn",
    name: "Intermediate Draws",
    icon: ["P", "p"],
    positions: [
      { goal: "Draw or win", placement: "7k/8/8/1p4K1/8/8/8/8" },
      { goal: "Draw or win", placement: "8/8/8/k2p4/3P4/8/8/7K" },
      { goal: "Draw or win", placement: "8/1k6/8/PK6/5p2/8/8/8" },
      { goal: "Draw or win", placement: "8/5k2/8/1P6/6p1/2K5/8/8" },
      { goal: "Draw or win", placement: "8/3K4/8/P7/1k3p2/8/8/8" },
    ],
  },
  {
    group: "Pawn",
    name: "Advanced Wins",
    icon: ["P", "p", "P"],
    positions: [
      { goal: "Win", placement: "8/4k3/5p2/2KP1P2/8/8/8/8" },
      { goal: "Win", placement: "8/8/4p3/4Pk2/8/4K3/5P2/8" },
      { goal: "Win", placement: "8/1p1k4/1P6/2PK4/8/8/8/8" },
      { goal: "Win", placement: "8/p4k2/1p6/1P2K3/P7/8/8/8" },
      { goal: "Win", placement: "8/4k3/6p1/8/2K2PP1/8/8/8" },
    ],
  },
  {
    group: "Pawn",
    name: "Advanced Draws",
    icon: ["p", "p", "P"],
    positions: [
      { goal: "Draw or win", placement: "7K/8/k1P5/7p/8/8/8/8" },
      { goal: "Draw or win", placement: "8/8/8/1p6/1k6/p7/P7/2K5" },
      { goal: "Draw or win", placement: "8/8/2k5/p7/1P6/P1K5/8/8" },
      { goal: "Draw or win", placement: "8/8/8/5kp1/7p/6KP/8/8" },
      { goal: "Draw or win", placement: "8/8/8/p1k5/1p6/8/1PK5/8" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Bishop",
    icon: ["B"],
    positions: [
      { goal: "Win", placement: "k7/8/PK6/8/2B5/8/8/8" },
      { goal: "Draw or win", placement: "8/8/8/8/2b5/p1k5/8/1K6" },
      { goal: "Win", placement: "4k3/8/3K1P2/8/1B6/8/7b/8" },
      { goal: "Win", placement: "5k2/1K6/2P5/b5B1/8/8/8/8" },
      { goal: "Win", placement: "8/3B2k1/3P4/7b/5K2/1P6/8/8" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Knight",
    icon: ["N"],
    positions: [
      { goal: "Win", placement: "1k6/8/2PK4/3N4/8/8/8/8" },
      { goal: "Win", placement: "8/6k1/5p2/4NKP1/8/8/8/8" },
      { goal: "Win", placement: "8/N4n2/8/1PK5/8/8/2k5/8" },
      { goal: "Draw or win", placement: "5k2/8/3KP3/5n2/8/1N6/8/8" },
      { goal: "Win", placement: "6N1/8/8/1PK3n1/8/8/2k5/8" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Knight vs Bishop",
    icon: ["b", "N"],
    positions: [
      { goal: "Win", placement: "k4b2/8/1PK5/8/4N3/8/8/8" },
      { goal: "Win", placement: "6B1/8/8/2K1P1k1/8/8/1n6/8" },
      { goal: "Win", placement: "8/8/8/5k2/8/3PK3/4N3/5b2" },
      { goal: "Win", placement: "8/1B6/8/2K1Pn2/8/8/k7/8" },
      { goal: "Win", placement: "8/5bk1/5p2/3NKP2/8/6P1/8/8" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Knight vs Pawns",
    icon: ["p", "p", "N"],
    positions: [
      { goal: "Win", placement: "8/8/8/8/8/7p/3N1K2/7k" },
      { goal: "Draw or win", placement: "8/8/8/8/4k3/1p6/8/6NK" },
      { goal: "Win", placement: "8/5p2/5Np1/4k1P1/8/4K3/8/8" },
      { goal: "Draw or win", placement: "8/4K3/5N2/8/2p5/2p5/6k1/8" },
      { goal: "Win", placement: "8/8/4p3/2kNP3/8/8/1K6/8" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Bishop vs Pawns",
    icon: ["p", "p", "B"],
    positions: [
      { goal: "Win", placement: "8/8/4p3/1BPk2K1/8/8/8/8" },
      { goal: "Draw or win", placement: "5B2/8/8/k7/p7/4K3/8/8" },
      { goal: "Win", placement: "7B/8/2k1p3/2P5/8/8/4K3/8" },
      { goal: "Draw or win", placement: "K7/8/7k/8/2p5/2p4B/8/8" },
      { goal: "Win", placement: "8/8/4p3/4P3/5k1B/8/K7/8" },
    ],
  },
  {
    group: "Rook",
    name: "Winning Rook Endings",
    icon: ["P", "R"],
    positions: [
      { goal: "Win", placement: "R7/P5k1/8/2K2P2/8/8/8/r7" },
      { goal: "Win", placement: "3K4/3P1k2/8/8/8/8/2r5/4R3" },
      { goal: "Win", placement: "K7/P7/5k2/8/8/8/7r/2R5" },
      { goal: "Win", placement: "8/8/8/3K2k1/3P4/8/5R2/2r5" },
      { goal: "Win", placement: "8/3P2k1/8/3K4/4R3/8/8/3r4" },
    ],
  },
  {
    group: "Rook",
    name: "Drawn Rook Endings",
    icon: ["p", "R"],
    positions: [
      { goal: "Draw or win", placement: "8/8/8/8/4pk2/R7/7r/4K3" },
      { goal: "Draw or win", placement: "8/8/8/8/1k6/p4R2/6K1/r7" },
      { goal: "Draw or win", placement: "8/8/R7/8/8/3p4/3k1K2/3r4" },
      { goal: "Draw or win", placement: "2R5/4k3/8/8/8/p7/5K2/r7" },
      { goal: "Draw or win", placement: "8/1r6/8/8/5kp1/8/7R/6K1" },
    ],
  },
  {
    group: "Rook",
    name: "Rook vs Pawns",
    icon: ["p", "p", "R"],
    positions: [
      { goal: "Win", placement: "8/8/8/1k6/1p6/4K3/8/7R" },
      { goal: "Win", placement: "8/8/8/2k2K2/1pp5/8/8/5R2" },
      { goal: "Draw or win", placement: "8/8/6KR/2k5/1pp5/8/8/8" },
      { goal: "Win", placement: "8/8/8/8/1pp5/2k1K3/8/5R2" },
      { goal: "Win", placement: "8/8/2PP3r/8/1k6/3K4/8/8" },
    ],
  },
  {
    group: "Queen",
    name: "Basic Queen Endings",
    icon: ["Q"],
    positions: [
      { goal: "Win", placement: "4q1k1/8/5K2/8/1Q6/8/8/8" },
      { goal: "Win", placement: "7k/7q/4KP2/8/4Q3/8/8/8" },
      { goal: "Win", placement: "6k1/7p/5KP1/4Q3/8/8/8/4q3" },
      { goal: "Win", placement: "8/1q4k1/4P3/6K1/6Q1/8/8/8" },
      { goal: "Win", placement: "8/6k1/4P3/4K3/7Q/8/8/1q6" },
    ],
  },
  {
    group: "Queen",
    name: "Defending Queen Endings",
    icon: ["p", "Q"],
    positions: [
      { goal: "Draw or win", placement: "8/2q5/8/1k6/p2Q4/8/6K1/8" },
      { goal: "Draw or win", placement: "8/8/4k3/7Q/5p2/8/6q1/1K6" },
      { goal: "Draw or win", placement: "8/5Q2/8/4kp2/8/8/2K5/6q1" },
      { goal: "Draw or win", placement: "8/8/4q3/3k4/Q1p5/8/8/5K2" },
      { goal: "Draw or win", placement: "1K6/8/1Q6/6qk/6p1/8/8/8" },
    ],
  },
  {
    group: "Queen",
    name: "Advanced Queen Endings",
    icon: ["P", "q", "Q"],
    positions: [
      { goal: "Win", placement: "1q6/8/k3PK2/8/6Q1/8/8/8" },
      { goal: "Win", placement: "q7/6k1/1Q2P3/7K/8/8/8/8" },
      { goal: "Win", placement: "1k2q3/8/4KP2/8/8/8/8/2Q5" },
      { goal: "Win", placement: "3q4/6k1/4P3/4K3/8/Q7/8/8" },
      { goal: "Win", placement: "k7/8/3q2KP/5Q2/8/8/8/8" },
    ],
  },
  {
    group: "Queen",
    name: "Queen vs Pawns",
    icon: ["p", "p", "Q"],
    positions: [
      { goal: "Win", placement: "K7/8/8/3Q4/8/8/3pk3/8" },
      { goal: "Win", placement: "8/8/8/8/1K6/8/pk6/4Q3" },
      { goal: "Draw or win", placement: "8/2P5/1K6/5q2/8/8/8/7k" },
      { goal: "Draw or win", placement: "2K5/P7/8/3q4/8/8/8/7k" },
      { goal: "Win", placement: "8/3Q4/8/8/3K4/5k2/6pp/8" },
    ],
  },
  {
    group: "Imbalances",
    name: "Rook vs Minor Piece",
    icon: ["b", "R"],
    positions: [
      { goal: "Win", placement: "6k1/8/1b4K1/8/8/8/7R/8" },
      { goal: "Draw or win", placement: "8/8/8/3k4/8/7r/3KB3/8" },
      { goal: "Win", placement: "6n1/8/8/8/7K/8/4k3/3R4" },
      { goal: "Win", placement: "8/8/1k6/6R1/7n/8/8/6K1" },
      { goal: "Draw or win", placement: "8/8/4k3/8/2K2B2/8/8/1r6" },
    ],
  },
  {
    group: "Imbalances",
    name: "Rook vs Two Minor Pieces",
    icon: ["n", "b", "R"],
    positions: [
      { goal: "Win", placement: "6bk/8/6K1/2R5/8/8/8/n7" },
      { goal: "Draw or win", placement: "8/n7/8/3RK1b1/8/k7/8/8" },
      { goal: "Win", placement: "7k/7r/5K2/7N/8/8/1B6/8" },
      { goal: "Win", placement: "8/2B5/8/3k1K2/6B1/8/6r1/8" },
      { goal: "Win", placement: "8/4k1b1/2K2n2/1P6/8/8/4P3/3R4" },
    ],
  },
  {
    group: "Imbalances",
    name: "Queen vs Two Rooks",
    icon: ["r", "r", "Q"],
    positions: [
      { goal: "Win", placement: "6k1/6q1/4K3/8/8/8/R7/2R5" },
      { goal: "Draw or win", placement: "2k5/rr6/8/4Q3/3K4/8/8/8" },
      { goal: "Win", placement: "6k1/8/8/5K2/2r5/5Q2/8/6r1" },
      { goal: "Draw or win", placement: "8/6qk/8/6K1/8/3R4/8/1R6" },
      { goal: "Win", placement: "7Q/8/3rk3/8/8/4K3/2r5/8" },
    ],
  },
  {
    group: "Imbalances",
    name: "Basic Imbalances",
    icon: ["n", "Q"],
    positions: [
      { goal: "Win", placement: "8/1k6/2b5/4K3/8/8/8/7Q" },
      { goal: "Win", placement: "8/8/4kn2/8/2K5/8/8/7Q" },
      { goal: "Win", placement: "k7/6b1/1P2K3/8/8/8/8/3R4" },
      { goal: "Win", placement: "8/4nk2/8/2K2P2/8/8/8/7R" },
      { goal: "Win", placement: "1q6/4P2K/5P2/8/6k1/8/8/8" },
    ],
  },
  {
    group: "Imbalances",
    name: "Advanced Imbalances",
    icon: ["r", "P", "Q"],
    positions: [
      { goal: "Win", placement: "4k3/8/5P2/2R5/8/1K6/8/5b2" },
      { goal: "Win", placement: "8/8/1kP5/6R1/5n2/2K5/8/8" },
      { goal: "Win", placement: "8/8/4K3/8/5r2/8/1k2p3/7Q" },
      { goal: "Win", placement: "8/1P1P4/3K4/8/8/2k5/6q1/8" },
      { goal: "Win", placement: "8/2K5/1P2r3/2b2k2/8/8/8/3Q4" },
    ],
  },
];
