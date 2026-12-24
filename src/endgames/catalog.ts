export const themes = ["Checkmates", "Pawn", "Minor Piece", "Rook", "Queen", "Imbalances"] as const;
export type Theme = typeof themes[number];

// White moves first. The UCI line preserves the tablebase result at every ply.
type Example = Readonly<{
  goal: "Checkmate" | "Win" | "Draw or win";
  placement: string;
  moves: string;
}>;

export type Drill = Readonly<{
  group: Theme;
  name: string;
  positions: readonly [Example, Example, Example, Example, Example];
}>;

export const drills: readonly Drill[] = [
  {
    group: "Checkmates",
    name: "Two Rooks Mate",
    positions: [
      { goal: "Checkmate", placement: "8/4k3/R7/1R6/8/8/8/7K", moves: "b5b7 e7f8 a6a8" },
      { goal: "Checkmate", placement: "8/8/3k4/8/8/8/6K1/RR6", moves: "a1a6 d6c7 a6h6 c7d8 h6h7 d8c8 h7g7 c8d8 b1b8" },
      { goal: "Checkmate", placement: "8/8/8/5k2/8/1K6/8/6RR", moves: "h1h6 f5e5 b3c4 e5e4 h6f6 e4e5 g1f1 e5e4 f6e6" },
      { goal: "Checkmate", placement: "7K/8/8/8/3k4/8/7R/R7", moves: "h2h5 d4e4 a1a4 e4f3 h5h3 f3g2 h3b3 g2f2 a4a2 f2e1 b3b1" },
      { goal: "Checkmate", placement: "R7/8/6K1/8/4k3/8/8/7R", moves: "a8a4 e4d5 h1c1 d5e6 a4d4 e6e7 c1e1 e7f8 d4d8" },
    ],
  },
  {
    group: "Checkmates",
    name: "Queen Mate",
    positions: [
      { goal: "Checkmate", placement: "6k1/8/5K2/8/3Q4/8/8/8", moves: "f6g6 g8f8 d4d8" },
      { goal: "Checkmate", placement: "8/8/1k6/8/4Q3/8/8/6K1", moves: "e4e6 b6c7 g1f2 c7d8 e6f7 d8c8 f2f3 c8d8 f3e4 d8c8 e4d5 c8d8 d5d6 d8c8 f7c7" },
      { goal: "Checkmate", placement: "8/8/8/4k3/8/8/1K6/6Q1", moves: "g1g6 e5d5 g6f6 d5c5 f6e6 c5b5 e6d6 b5a5 d6b8 a5a6 b2c3 a6a5 b8b7 a5a4 b7a6" },
      { goal: "Checkmate", placement: "8/8/5Q2/8/1K6/7k/8/8", moves: "f6g7 h3h4 b4c5 h4h5 c5d5 h5h4 d5e4 h4h5 e4f5 h5h4 g7g4" },
      { goal: "Checkmate", placement: "8/2Q5/6K1/8/3k4/8/8/8", moves: "g6f6 d4d5 c7c3 d5e4 c3d2 e4f3 f6f5 f3g3 d2e2 g3h3 f5f4 h3h4 e2g4" },
    ],
  },
  {
    group: "Checkmates",
    name: "Rook Mate",
    positions: [
      { goal: "Checkmate", placement: "3k4/8/3K4/8/8/8/8/R7", moves: "a1a8" },
      { goal: "Checkmate", placement: "8/5k2/8/8/2K5/8/8/7R", moves: "h1h6 f7g8 h6e6 g8f8 c4d5 f8g7 d5d6 g7f8 e6e7 f8g8 e7d7 g8h8 d6e6 h8g8 e6f6 g8h8 f6g6 h8g8 d7d8" },
      { goal: "Checkmate", placement: "8/8/8/2k5/8/8/5K2/1R6", moves: "f2e3 c5d6 e3e4 d6c6 e4e5 c6c5 b1c1 c5b5 e5d4 b5b6 d4d5 b6b7 d5d6 b7b6 c1c5 b6b7 c5c6 b7b8 c6c7 b8a8 d6c6 a8b8 c6b6 b8a8 c7c8" },
      { goal: "Checkmate", placement: "8/1R6/8/6k1/8/3K4/8/8", moves: "b7f7 g5g6 f7f8 g6h7 f8f5 h7g8 d3e4 g8g7 e4e5 g7g6 e5e6 g6g7 f5f6 g7g8 f6f7 g8h8 e6f6 h8g8 f6g6 g8h8 f7f8" },
      { goal: "Checkmate", placement: "K7/8/8/8/4k3/R7/8/8", moves: "a8b7 e4e5 b7c6 e5e4 c6d6 e4f4 d6d5 f4f5 a3a4 f5f6 d5d6 f6f5 a4d4 f5g6 d6e6 g6g5 d4e4 g5g6 e4e5 g6g7 e5g5 g7h6 e6f6 h6h7 f6f7 h7h6 g5f5 h6h7 f5h5" },
    ],
  },
  {
    group: "Checkmates",
    name: "Two Bishops Mate",
    positions: [
      { goal: "Checkmate", placement: "7k/8/5K2/4BB2/8/8/8/8", moves: "f6f7" },
      { goal: "Checkmate", placement: "1k6/8/3K4/8/2B5/2B5/8/8", moves: "d6c6 b8c8 c3f6 c8b8 c6b6 b8c8 c4e6 c8b8 f6e5 b8a8 e6d5" },
      { goal: "Checkmate", placement: "8/8/5k2/8/8/2K5/8/2B2B2", moves: "c3d4 f6e6 f1c4 e6e7 d4e5 e7e8 e5e6 e8d8 e6d6 d8e8 c1h6 e8d8 c4f7 d8c8 d6c6 c8d8 h6f8 d8c8 f8e7 c8b8 c6b6 b8c8 f7e6 c8b8 e7d6 b8a8 e6d5" },
      { goal: "Checkmate", placement: "8/2B5/8/8/4k3/8/6K1/3B4", moves: "c7b8 e4d5 g2f3 d5d4 b8a7 d4e5 d1b3 e5d6 f3e4 d6d7 a7c5 d7c6 e4d4 c6d7 d4d5 d7c7 b3c4 c7d8 d5d6 d8e8 d6c6 e8d8 c4f7 d8c8 c5e7 c8b8 c6b6 b8c8 f7e6 c8b8 e7d6 b8a8 e6d5" },
      { goal: "Checkmate", placement: "K7/8/8/3k4/8/7B/7B/8", moves: "a8b7 d5c5 b7c7 c5d5 h3f5 d5c5 h2e5 c5d5 e5g7 d5c5 f5e6 c5b4 c7c6 b4a3 c6c5 a3a4 g7b2 a4a5 e6b3 a5a6 c5c6 a6a7 b3e6 a7a6 b2c3 a6a7 c6c7 a7a8 c7b6 a8b8 c3e5 b8a8 e6d5" },
    ],
  },
  {
    group: "Checkmates",
    name: "Bishop and Knight Mate",
    positions: [
      { goal: "Checkmate", placement: "7k/4N3/3B2K1/8/8/8/8/8", moves: "d6e5" },
      { goal: "Checkmate", placement: "2k5/8/2K5/2N5/8/8/8/5B2", moves: "c5b7 c8b8 b7d6 b8a7 c6c7 a7a8 f1b5 a8a7 d6c8 a7a8 b5c6" },
      { goal: "Checkmate", placement: "8/6k1/8/4K3/8/3N4/8/2B5", moves: "e5f5 g7g8 f5e6 g8f8 d3e5 f8e8 e5f7 e8f8 f7d6 f8g8 e6f6 g8h7 f6f7 h7h8 f7g6 h8g8 c1h6 g8h8 d6e8 h8g8 e8f6 g8h8 h6g7" },
      { goal: "Checkmate", placement: "8/8/2k5/8/5K2/8/1B6/6N1", moves: "f4e5 c6d7 e5d5 d7c7 d5c5 c7c8 c5c6 c8b8 b2d4 b8a8 g1h3 a8b8 h3g5 b8a8 g5e6 a8b8 e6c7 b8c8 d4a7 c8d8 c7d5 d8e8 a7d4 e8d8 d4e5 d8c8 d5e7 c8d8 c6d6 d8e8 d6e6 e8d8 e5b8 d8e8 b8c7 e8f8 e7f5 f8e8 f5g7 e8f8 e6f6 f8g8 g7e6 g8h8 c7f4 h8g8 f6g6 g8h8 g6f7 h8h7 e6f8 h7h8 f4e5" },
      { goal: "Checkmate", placement: "8/8/8/4k3/8/1N6/8/K4B2", moves: "a1b2 e5f6 b2c3 f6g7 c3d4 g7f6 d4d5 f6g7 d5e6 g7g6 e6e7 g6h7 e7f6 h7h8 b3c5 h8g8 c5d7 g8h8 d7f8 h8g8 f8g6 g8h7 f1c4 h7h6 c4g8 h6h5 g6e5 h5h4 g8d5 h4h5 d5e4 h5h6 e5f7 h6h5 f6f5 h5h4 e4f3 h4g3 f7e5 g3h3 f5f4 h3h4 e5g6 h4h3 f3b7 h3h2 f4f3 h2h3 b7a6 h3h2 g6f4 h2g1 f3g3 g1h1 a6b5 h1g1 f4h3 g1h1 b5c6" },
    ],
  },
  {
    group: "Checkmates",
    name: "Queen vs Rook",
    positions: [
      { goal: "Checkmate", placement: "6k1/3r4/5K2/8/7Q/8/8/8", moves: "h4g4 g8h8 g4d7 h8g8 d7g7" },
      { goal: "Checkmate", placement: "7k/6r1/5K2/8/8/1Q6/8/8", moves: "b3b8 h8h7 b8e8 g7a7 e8g6 h7h8 g6g1 a7h7 g1g3 h7h6 f6f7 h6h7 f7f8 h7f7 f8f7 h8h7 g3g7" },
      { goal: "Checkmate", placement: "2k5/2r5/8/3K4/8/8/8/6Q1", moves: "g1g4 c8b7 g4a4 b7b6 d5d6 c7c8 a4b4 b6a7 b4b5 c8b8 b5a5 a7b7 d6d7 b8h8 a5d5 b7b6 d5d4 b6b5 d4h8 b5c4 h8h4 c4d3 d7e6 d3e3 e6d5 e3f3 d5d4 f3e2 h4g4 e2f2 d4d3 f2f1 d3e3 f1e1 g4e2" },
      { goal: "Checkmate", placement: "8/5k2/4r3/6K1/8/8/2Q5/8", moves: "c2h7 f7e8 h7c7 e8f8 c7d8 f8f7 g5f5 e6e7 d8d5 f7g7 f5g5 e7f7 d5d8 f7f1 d8d4 g7f8 g5g6 f8e8 d4e4 e8d7 e4d3 d7c6 d3f1 c6c5 f1c1 c5d4 g6f6 d4d5 c1c3 d5e4 c3d2 e4f3 f6f5 f3g3 d2e2 g3h3 f5f4 h3h4 e2g4" },
      { goal: "Checkmate", placement: "8/8/5rk1/8/8/4Q3/K7/8", moves: "a2b3 g6f5 b3c4 f6a6 e3e8 a6d6 e8h5 f5e4 h5g4 e4e5 g4g5 e5e6 c4c5 d6d7 g5g6 e6e7 c5c6 e7f8 g6h6 d7g7 c6d6 f8g8 h6e6 g8h7 e6e4 g7g6 d6e7 h7g7 e4h4 g6a6 h4d4 g7h6 e7f7 h6h5 d4d5 h5g4 d5c4 g4f3 c4a6 f3e3 a6a3 e3d4 f7f6 d4e4 a3c3 e4d5 c3b4 d5c6 f6e6 c6c7 b4b5 c7c8 e6d6 c8d8 b5b8" },
    ],
  },
  {
    group: "Pawn",
    name: "Winning King and Pawn",
    positions: [
      { goal: "Win", placement: "8/1k6/8/2PK4/8/8/8/8", moves: "d5d6 b7c8 d6c6 c8d8 c6b7 d8e8 c5c6 e8f7 c6c7 f7g6 c7c8q" },
      { goal: "Win", placement: "4k3/8/4K3/4P3/8/8/8/8", moves: "e6f6 e8f8 e5e6 f8e8 e6e7 e8d7 f6f7 d7d6 e7e8q" },
      { goal: "Win", placement: "8/4k3/8/P7/1K6/8/8/8", moves: "a5a6 e7d6 a6a7 d6e5 a7a8q" },
      { goal: "Win", placement: "5k2/8/8/4K3/8/8/5P2/8", moves: "e5f6 f8g8 f2f3 g8f8 f3f4 f8g8 f4f5 g8h7 f6e6 h7h6 f5f6 h6g5 f6f7 g5f4 f7f8q" },
      { goal: "Win", placement: "8/k1P5/2K5/8/8/8/8/8", moves: "c7c8r" },
    ],
  },
  {
    group: "Pawn",
    name: "Drawn King and Pawn",
    positions: [
      { goal: "Draw or win", placement: "8/8/8/4p3/4k3/8/8/4K3", moves: "e1e2 e4d4 e2d2 e5e4 d2e2 e4e3 e2e1 d4d3 e1d1 e3e2 d1e1 d3e3" },
      { goal: "Draw or win", placement: "8/8/2p5/2k5/8/8/1K6/8", moves: "b2c3 c5b5 c3b3 c6c5 b3c3 c5c4 c3c2 b5b4 c2b2 c4c3 b2c2 b4c4 c2c1 c4d3 c1d1 c3c2 d1c1 d3c3" },
      { goal: "Draw or win", placement: "8/8/8/8/1k6/p7/3K4/8", moves: "d2c2 b4c4 c2b1 c4b3 b1a1 a3a2" },
      { goal: "Draw or win", placement: "8/8/6p1/6k1/8/8/6K1/8", moves: "g2g3 g5h5 g3h3 g6g5 h3g3 g5g4 g3g2 h5h4 g2h2 g4g3 h2g2 h4g4 g2g1 g4h3 g1h1 g3g2 h1g1 h3g3" },
      { goal: "Draw or win", placement: "8/8/8/3pk3/8/3K4/8/8", moves: "d3e3 d5d4 e3d3 e5d5 d3d2 d5e4 d2e2 d4d3 e2d2 e4d4 d2d1 d4e3 d1e1 d3d2 e1d1 e3d3" },
    ],
  },
  {
    group: "Pawn",
    name: "Intermediate Wins",
    positions: [
      { goal: "Win", placement: "7k/8/3P4/8/8/6p1/8/K7", moves: "d6d7 g3g2 d7d8q" },
      { goal: "Win", placement: "8/8/8/8/1Pp2k2/8/3K4/8", moves: "d2c3 f4e5 c3c4 e5d6 c4b5 d6c7 b5a6 c7b8 b4b5 b8c7 b5b6 c7c8 a6a7 c8d7 b6b7 d7e6 b7b8q" },
      { goal: "Win", placement: "8/8/8/3p4/3P4/4K3/8/2k5", moves: "e3f4 c1d2 f4e5 d2e3 e5d5 e3d3 d5e5 d3c4 d4d5 c4c5 e5e6 c5b6 d5d6 b6c6 d6d7 c6c7 e6e7 c7c6 d7d8q" },
      { goal: "Win", placement: "8/8/8/8/4K1p1/2P5/3k4/8", moves: "c3c4 d2c3 c4c5 c3b4 c5c6 g4g3 e4f3 b4c5 c6c7 g3g2 c7c8q" },
      { goal: "Win", placement: "8/6k1/8/1P1K4/6p1/8/8/8", moves: "d5e4 g4g3 e4f3 g3g2 f3g2 g7f8 b5b6 f8e8 b6b7 e8d8 b7b8q" },
    ],
  },
  {
    group: "Pawn",
    name: "Intermediate Draws",
    positions: [
      { goal: "Draw or win", placement: "7k/8/8/1p4K1/8/8/8/8", moves: "g5f4 b5b4 f4e3 b4b3 e3d3 b3b2 d3c2 b2b1q c2b1" },
      { goal: "Draw or win", placement: "8/8/8/k2p4/3P4/8/8/7K", moves: "h1g2 a5b5 g2f3 b5c4 f3e3 c4c3 e3e2 c3d4 e2d2 d4e4 d2e2 e4d4 e2d2 d4e4 d2e2 e4d4" },
      { goal: "Draw or win", placement: "8/1k6/8/PK6/5p2/8/8/8", moves: "a5a6 b7a8 b5c4 f4f3 c4d3 f3f2 d3e2 f2f1q e2f1 a8a7 f1e2 a7a6" },
      { goal: "Draw or win", placement: "8/5k2/8/1P6/6p1/2K5/8/8", moves: "b5b6 g4g3 b6b7 g3g2 b7b8q g2g1q b8c7 f7e6 c7c6 e6e7 c6c7 e7e6 c7c6 e6e7 c6c7 e7e6" },
      { goal: "Draw or win", placement: "8/3K4/8/P7/1k3p2/8/8/8", moves: "a5a6 f4f3 a6a7 f3f2 a7a8q f2f1q a8b8 f1b5 b8b5 b4b5" },
    ],
  },
  {
    group: "Pawn",
    name: "Advanced Wins",
    positions: [
      { goal: "Win", placement: "8/4k3/5p2/2KP1P2/8/8/8/8", moves: "c5c6 e7d8 c6d6 d8e8 d6c7 e8f8 c7c6 f8g8 d5d6 g8h7 c6d5 h7h6 d5e4 h6g5 d6d7 g5h6 d7d8q" },
      { goal: "Win", placement: "8/8/4p3/4Pk2/8/4K3/5P2/8", moves: "f2f4 f5g6 e3e4 g6f7 e4d4 f7e8 d4c5 e8d7 c5b6 d7e8 b6c7 e8e7 c7c6 e7e8 c6d6 e8d8 d6e6 d8c7 e6f7 c7d7 e5e6 d7d6 e6e7 d6d5 e7e8q" },
      { goal: "Win", placement: "8/1p1k4/1P6/2PK4/8/8/8/8", moves: "d5d4 d7c6 d4c4 c6d7 c4d5 d7e7 c5c6 b7c6 d5c6 e7e6 b6b7 e6e5 b7b8q" },
      { goal: "Win", placement: "8/p4k2/1p6/1P2K3/P7/8/8/8", moves: "e5d5 f7f6 d5c6 f6e5 c6b7 e5d4 b7a7 d4c5 a7b7 c5b4 b7b6 b4a4 b6c6 a4a5 c6c5 a5a4 b5b6 a4b3 c5d4 b3b4 b6b7 b4b5 b7b8q" },
      { goal: "Win", placement: "8/4k3/6p1/8/2K2PP1/8/8/8", moves: "c4d5 e7d7 d5e5 d7e7 g4g5 e7f7 e5d6 f7f8 d6e6 f8g7 e6e7 g7g8 e7f6 g8f8 f6g6 f8e7 g6h7 e7e6 g5g6 e6f5 g6g7 f5f4 g7g8q" },
    ],
  },
  {
    group: "Pawn",
    name: "Advanced Draws",
    positions: [
      { goal: "Draw or win", placement: "7K/8/k1P5/7p/8/8/8/8", moves: "h8g7 h5h4 g7f6 h4h3 f6e7 h3h2 c6c7 h2h1q c7c8q a6a7 c8c5 a7b8 c5e5 b8b7 e5b5 b7c8 b5c5 c8b8 c5e5 b8a7 e5c5 a7b8" },
      { goal: "Draw or win", placement: "8/8/8/1p6/1k6/p7/P7/2K5", moves: "c1c2 b4a5 c2b3 b5b4 b3c2 a5a4 c2b1 b4b3 a2b3 a4b3 b1a1 a3a2" },
      { goal: "Draw or win", placement: "8/8/2k5/p7/1P6/P1K5/8/8", moves: "b4a5 c6c5 a3a4 c5d5 a5a6 d5c6 a4a5 c6c7 a6a7 c7b7 a7a8q b7a8 a5a6 a8a7 c3d4 a7a6" },
      { goal: "Draw or win", placement: "8/8/8/5kp1/7p/6KP/8/8", moves: "g3f3 f5e6 f3g4 e6f6 g4f3 f6e5 f3e3 e5f6 e3f3 f6e5 f3e3 e5f5 e3f3 f5e6 f3g4 e6f6 g4f3" },
      { goal: "Draw or win", placement: "8/8/8/p1k5/1p6/8/1PK5/8", moves: "b2b3 c5d4 c2d2 d4e4 d2e2 e4d4 e2d2 d4e4 d2e2 e4d4 e2d2" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Bishop",
    positions: [
      { goal: "Win", placement: "k7/8/PK6/8/2B5/8/8/8", moves: "c4e6 a8b8 a6a7 b8a8 e6d5" },
      { goal: "Draw or win", placement: "8/8/8/8/2b5/p1k5/8/1K6", moves: "b1a1 c3b3 a1b1 a3a2 b1a1 b3a3" },
      { goal: "Win", placement: "4k3/8/3K1P2/8/1B6/8/7b/8", moves: "d6e6 e8d8 f6f7 d8c7 f7f8q" },
      { goal: "Win", placement: "5k2/1K6/2P5/b5B1/8/8/8/8", moves: "g5e3 f8e8 e3b6 a5b6 b7b6 e8d8 b6b7 d8e7 c6c7 e7f6 c7c8q" },
      { goal: "Win", placement: "8/3B2k1/3P4/7b/5K2/1P6/8/8", moves: "b3b4 h5d1 b4b5 d1c2 b5b6 c2b1 b6b7 b1a2 b7b8q" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Knight",
    positions: [
      { goal: "Win", placement: "1k6/8/2PK4/3N4/8/8/8/8", moves: "c6c7 b8c8 d5b6 c8b7 c7c8q" },
      { goal: "Win", placement: "8/6k1/5p2/4NKP1/8/8/8/8", moves: "g5f6 g7h8 f6f7 h8g7 f5e6 g7f8 e5g6 f8g7 f7f8q" },
      { goal: "Win", placement: "8/N4n2/8/1PK5/8/8/2k5/8", moves: "a7c6 f7g5 b5b6 g5e4 c5d4 e4d6 c6a5 d6f5 d4e5 f5e7 b6b7 c2d3 b7b8q" },
      { goal: "Draw or win", placement: "5k2/8/3KP3/5n2/8/1N6/8/8", moves: "d6d7 f5e7 d7d8 e7c6 d8d7 c6e5 d7d8 e5c6 d8d7 c6e5 d7d8 e5c6" },
      { goal: "Win", placement: "6N1/8/8/1PK3n1/8/8/2k5/8", moves: "b5b6 g5e6 c5d6 e6d8 d6c7 d8e6 c7c8 e6c5 g8f6 c2c3 f6d7 c5a6 c8b7 a6b4 b7a8 c3c4 b6b7 b4a6 a8a7 c4b5 d7c5 a6c5 b7b8q" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Knight vs Bishop",
    positions: [
      { goal: "Win", placement: "k4b2/8/1PK5/8/4N3/8/8/8", moves: "c6c7 f8d6 c7c8 d6e5 e4f6 e5f6 b6b7 a8a7 b7b8q" },
      { goal: "Win", placement: "6B1/8/8/2K1P1k1/8/8/1n6/8", moves: "c5c6 b2a4 g8c4 a4c3 c4d3 c3a4 d3c2 a4c3 e5e6 g5f6 c6d6 c3b5 d6d7 f6e5 e6e7 b5d6 c2b3 d6e4 e7e8q" },
      { goal: "Win", placement: "8/8/8/5k2/8/3PK3/4N3/5b2", moves: "e2g3 f5f6 g3f1 f6e5 d3d4 e5d5 e3d3 d5e6 d3e4 e6d6 d4d5 d6c5 e4e5 c5b6 e5e6 b6c5 f1e3 c5d4 d5d6 d4e3 d6d7 e3e4 d7d8q" },
      { goal: "Win", placement: "8/1B6/8/2K1Pn2/8/8/k7/8", moves: "e5e6 a2b3 b7e4 f5g7 e6e7 b3a4 e4c6 a4a5 c6d7 a5a6 c5d6 a6b6 d6e5 b6c5 e5f6 c5d6 d7c6 g7h5 f6f7 d6c6 e7e8q" },
      { goal: "Win", placement: "8/5bk1/5p2/3NKP2/8/6P1/8/8", moves: "d5f6 g7h6 f6e4 h6h5 e4f2 f7a2 g3g4 h5g5 e5d6 a2b1 d6e6 b1a2 e6e7 a2b1 f5f6 b1a2 f6f7 a2b1 f7f8q" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Knight vs Pawns",
    positions: [
      { goal: "Win", placement: "8/8/8/8/8/7p/3N1K2/7k", moves: "d2f1 h3h2 f1g3" },
      { goal: "Draw or win", placement: "8/8/8/8/4k3/1p6/8/6NK", moves: "g1e2 b3b2 e2c3 e4d3 c3b1 d3c2 b1a3 c2b3 a3b1 b3c2 b1a3 c2b3 a3b1 b3c2" },
      { goal: "Win", placement: "8/5p2/5Np1/4k1P1/8/4K3/8/8", moves: "f6h7 e5d5 e3f4 d5d6 f4e4 d6d7 e4e5 d7e7 h7f6 e7d8 f6e4 d8c7 e4d6 c7b6 d6f7 b6c6 f7h8 c6d7 h8g6 d7e8 g6h4 e8f7 g5g6 f7g7 e5e6 g7h6 e6f6 h6h5 g6g7 h5g4 g7g8q" },
      { goal: "Draw or win", placement: "8/4K3/5N2/8/2p5/2p5/6k1/8", moves: "f6d5 c3c2 d5e3 g2h3 e3c2 c4c3 c2e3 c3c2 e3c2" },
      { goal: "Win", placement: "8/8/4p3/2kNP3/8/8/1K6/8", moves: "d5f6 c5d4 f6d7 d4c4 b2c2 c4d4 c2b3 d4d5 b3b4 d5c6 d7f6 c6b6 f6h5 b6c6 h5f4 c6b6 f4e6 b6c6 e6d4 c6d5 e5e6 d5d6 b4b5 d6e7 b5c6 e7f6 c6d6 f6g7 e6e7 g7f7 d6d7 f7f6 e7e8q" },
    ],
  },
  {
    group: "Minor Piece",
    name: "Bishop vs Pawns",
    positions: [
      { goal: "Win", placement: "8/8/4p3/1BPk2K1/8/8/8/8", moves: "c5c6 d5d6 g5f6 e6e5 f6f5 e5e4 f5e4 d6c7 e4d5 c7b6 b5d3 b6c7 d5c5 c7d8 c5d6 d8e8 c6c7 e8f7 c7c8q" },
      { goal: "Draw or win", placement: "5B2/8/8/k7/p7/4K3/8/8", moves: "f8b4 a5b4 e3d2 a4a3 d2c2 a3a2 c2b2 a2a1q b2a1" },
      { goal: "Win", placement: "7B/8/2k1p3/2P5/8/8/4K3/8", moves: "h8d4 c6d5 e2f3 d5c6 f3e4 c6c7 d4e5 c7c6 e5d6 c6b5 e4e5 b5c6 e5e6 c6b5 e6d7 b5c4 c5c6 c4d5 c6c7 d5e4 c7c8q" },
      { goal: "Draw or win", placement: "K7/8/7k/8/2p5/2p4B/8/8", moves: "h3f5 h6g5 f5h7 g5f4 a8b7 f4e3 b7c6 e3d2 c6d5 c3c2 h7c2 d2c2 d5c4" },
      { goal: "Win", placement: "8/8/4p3/4P3/5k1B/8/K7/8", moves: "h4f6 f4e4 a2b3 e4d5 b3b4 d5c6 b4c4 c6b6 f6d8 b6c6 d8a5 c6d7 c4c5 d7e7 c5c6 e7f8 c6d7 f8f7 d7d6 f7g8 d6e6 g8g7 e6d7 g7h6 a5d2 h6h7 e5e6 h7g6 e6e7 g6f5 e7e8q" },
    ],
  },
  {
    group: "Rook",
    name: "Winning Rook Endings",
    positions: [
      { goal: "Win", placement: "R7/P5k1/8/2K2P2/8/8/8/r7", moves: "f5f6 g7f7 a8h8 a1c1 c5b4 c1b1 b4a3 b1a1 a3b2 a1b1 b2b1" },
      { goal: "Win", placement: "3K4/3P1k2/8/8/8/8/2r5/4R3", moves: "e1f1 f7g6 f1f4 g6g5 f4d4 c2a2 d8e8 a2a8 d7d8q a8d8 e8d8" },
      { goal: "Win", placement: "K7/P7/5k2/8/8/8/7r/2R5", moves: "c1c6 f6e5 a8b8 h2b2 b8c7 b2a2 c7b7 a2a7 b7a7" },
      { goal: "Win", placement: "8/8/8/3K2k1/3P4/8/5R2/2r5", moves: "d5d6 c1d1 d4d5 g5g6 d6e6 d1e1 e6d7 e1d1 d5d6 g6g7 d7e7 d1e1 e7d8 e1d1 d6d7 g7g6 f2f4 g6g5 f4e4 g5f5 e4e2 f5f6 d8e8 f6f5 e8e7 f5f4 e2e6 d1d7 e7d7" },
      { goal: "Win", placement: "8/3P2k1/8/3K4/4R3/8/8/3r4", moves: "e4d4 d1d4 d5d4 g7f6 d7d8q" },
    ],
  },
  {
    group: "Rook",
    name: "Drawn Rook Endings",
    positions: [
      { goal: "Draw or win", placement: "8/8/8/8/4pk2/R7/7r/4K3", moves: "a3b3 e4e3 b3b8 f4f3 b8f8 f3e4 f8e8 e4f3 e8f8 f3e4 f8e8 e4f3 e8f8" },
      { goal: "Draw or win", placement: "8/8/8/8/1k6/p4R2/6K1/r7", moves: "f3f4 b4c3 f4f3 c3b4 f3f4 b4c3 f4f3 c3b4" },
      { goal: "Draw or win", placement: "8/8/R7/8/8/3p4/3k1K2/3r4", moves: "a6a2 d2c3 a2a3 c3c2 a3a2 c2c3 a2a3 c3c2 a3a2 c2c3" },
      { goal: "Draw or win", placement: "2R5/4k3/8/8/8/p7/5K2/r7", moves: "f2g2 a3a2 c8c7 e7d8 c7a7 a1e1 a7a2 d8e8 a2a8 e8f7 a8a7 e1e7 a7e7 f7e7" },
      { goal: "Draw or win", placement: "8/1r6/8/8/5kp1/8/7R/6K1", moves: "h2f2 f4g3 f2g2 g3h4 g2h2 h4g3 h2g2 g3f4 g2f2 f4g3 f2g2" },
    ],
  },
  {
    group: "Rook",
    name: "Rook vs Pawns",
    positions: [
      { goal: "Win", placement: "8/8/8/1k6/1p6/4K3/8/7R", moves: "e3d4 b5c6 h1b1 c6d6 b1b4" },
      { goal: "Win", placement: "8/8/8/2k2K2/1pp5/8/8/5R2", moves: "f5e4 b4b3 f1f8 b3b2 f8b8 c4c3 e4d3 c3c2 d3c2 c5c4 b8b2" },
      { goal: "Draw or win", placement: "8/8/6KR/2k5/1pp5/8/8/8", moves: "h6h5 c5d4 h5b5 c4c3 b5b4 d4c5 b4b8 c5c4 b8c8 c4d4 c8c3 d4c3" },
      { goal: "Win", placement: "8/8/8/8/1pp5/2k1K3/8/5R2", moves: "f1c1 c3b3 e3d4 c4c3 d4d3 b3b2 c1c2 b2b1 c2h2 c3c2 h2c2 b4b3 c2c4 b3b2 d3c3 b1c1 c3b3 c1d2 b3b2" },
      { goal: "Win", placement: "8/8/2PP3r/8/1k6/3K4/8/8", moves: "d6d7 h6h3 d3e4 h3h4 e4f5 h4h5 f5g4 h5d5 g4f4 b4b5 c6c7 d5d7 c7c8q" },
    ],
  },
  {
    group: "Queen",
    name: "Basic Queen Endings",
    positions: [
      { goal: "Win", placement: "4q1k1/8/5K2/8/1Q6/8/8/8", moves: "b4g4 e8g6 g4g6" },
      { goal: "Win", placement: "7k/7q/4KP2/8/4Q3/8/8/8", moves: "e4h7 h8h7 f6f7 h7g7 e6e7 g7g6 f7f8q" },
      { goal: "Win", placement: "6k1/7p/5KP1/4Q3/8/8/8/4q3", moves: "g6h7 g8h8 e5e1" },
      { goal: "Win", placement: "8/1q4k1/4P3/6K1/6Q1/8/8/8", moves: "g4d4 g7g8 d4d8 g8g7 d8d7 b7d7 e6d7 g7f7 d7d8q" },
      { goal: "Win", placement: "8/6k1/4P3/4K3/7Q/8/8/1q6", moves: "h4e7 g7g8 e7f7 g8h8 f7f8 h8h7 f8f5 b1f5 e5f5 h7g7 f5e5 g7f8 e5d6 f8e8 e6e7 e8f7 d6d7 f7f6 e7e8q" },
    ],
  },
  {
    group: "Queen",
    name: "Defending Queen Endings",
    positions: [
      { goal: "Draw or win", placement: "8/2q5/8/1k6/p2Q4/8/6K1/8", moves: "d4b2 b5c6 b2c3 c6d7 c3d4 c7d6 d4a4 d7e6 a4g4 e6e7 g4g7 e7e6 g7g4 e6e7 g4g7 e7e6 g7g4" },
      { goal: "Draw or win", placement: "8/8/4k3/7Q/5p2/8/6q1/1K6", moves: "h5e8 e6f6 e8d8 f6f5 d8f8 f5e6 f8f4 g2g1 b1a2 g1a7 a2b3 a7b6 b3c3 b6a5 c3d3 a5b5 f4c4 b5c4 d3c4" },
      { goal: "Draw or win", placement: "8/5Q2/8/4kp2/8/8/2K5/6q1", moves: "f7e7 e5f4 e7c7 f4e4 c7e7 e4f4 e7c7 f4e4 c7e7 e4f4" },
      { goal: "Draw or win", placement: "8/8/4q3/3k4/Q1p5/8/8/5K2", moves: "a4d1 d5c5 d1d2 e6f7 f1e2 f7e8 e2f2 e8f7 f2e2 f7e7 e2d1 e7g7 d2a5 c5d4 a5d2 d4c5 d2a5 c5d4 a5d2 d4c5" },
      { goal: "Draw or win", placement: "1K6/8/1Q6/6qk/6p1/8/8/8", moves: "b8a7 g5g7 a7a8 g7h8 a8a7 h8a1 a7b8 a1e5 b8a7 e5a1 a7b8 a1h8 b8a7 h8a1" },
    ],
  },
  {
    group: "Queen",
    name: "Advanced Queen Endings",
    positions: [
      { goal: "Win", placement: "1q6/8/k3PK2/8/6Q1/8/8/8", moves: "g4a4 a6b6 a4b4 b6c7 b4b8 c7b8 e6e7 b8c7 e7e8q" },
      { goal: "Win", placement: "q7/6k1/1Q2P3/7K/8/8/8/8", moves: "b6c7 g7h8 c7e5 h8g8 e5g5 g8h8 g5f6 h8g8 f6f7 g8h8 h5h6 a8h1 f7h5 h1h5 h6h5 h8g7 h5g5 g7g8 g5g6 g8f8 g6f6 f8e8 e6e7 e8d7 f6f7 d7d6 e7e8q" },
      { goal: "Win", placement: "1k2q3/8/4KP2/8/8/8/8/2Q5", moves: "e6f5 e8b5 f5f4 b5h5 c1c3 h5h4 f4e5 h4h8 c3c5 h8e8 e5f4 e8f7 c5e7 f7c4 f4g5 c4d5 g5h6 d5h1 h6g7 h1g2 g7h8 g2h2 h8g8 h2a2 e7f7 a2g2 f7g7 g2d5 f6f7 b8c8 g7g4 c8b8 g8g7 d5e5 g7h7 e5h2 h7g8 h2a2 g4e4 b8a7 g8f8 a2a5 e4e3 a7a6 f8g7 a5a1 g7g6 a1b1 g6f6 b1b2 f6e6 b2b4 e3d3 a6a5 d3f5 a5a4 f7f8q b4b3 e6f6 b3b6 f6g5 b6e3 f5f4 e3f4 f8f4" },
      { goal: "Win", placement: "3q4/6k1/4P3/4K3/8/Q7/8/8", moves: "a3g3 g7h8 g3h3 h8g7 h3g4 g7h6 g4f4 h6g6 f4f5 g6g7 f5f7 g7h6 f7f6 d8f6 e5f6 h6h5 f6f5 h5h4 e6e7 h4g3 e7e8q" },
      { goal: "Win", placement: "k7/8/3q2KP/5Q2/8/8/8/8", moves: "g6g7 d6d4 g7h7 d4a7 h7g8 a7g1 g8f8 g1d4 f5f3 a8b8 f3g3 b8a8 g3g2 a8b8 h6h7 d4f6 f8g8 f6d8 g8g7 d8d4 g7h6 d4f4 g2g5 f4f8 h6g6 f8e8 g6g7 e8d7 g7h8 d7d4 h8g8 d4c4 g8g7 c4d4 g7f8 d4b4 g5e7 b4f4 f8e8 f4a4 e7d7 a4e4 e8f8 e4f4 f8g8 f4g5 d7g7 g5d5 g8h8 d5f5 g7g3 b8c8 h8g7 f5d7 g7h6 d7e6 g3g6 e6e3 h6g7 e3e7 g7h8 e7e5 h8g8 e5d5 g8g7 d5d4 g6f6 d4d7 g7g8 d7d5 g8h8 c8b8 f6f8 b8c7 f8g7 c7d6 g7f6 d6d7 h8g7 d5g2 g7f7 g2d5 f7g6 d5g2 f6g5 g2c6 g6g7 c6c3 g5f6 c3g3 g7f7 g3b3 f7g6 b3g3 f6g5 g3d6 g6f7 d6e6 f7g7 e6h3 g5d5 d7e7 d5f7 e7d6 h7h8q h3h8 g7h8" },
    ],
  },
  {
    group: "Queen",
    name: "Queen vs Pawns",
    positions: [
      { goal: "Win", placement: "K7/8/8/3Q4/8/8/3pk3/8", moves: "d5e4 e2f2 e4d3 f2e1 d3e3 e1d1 a8b7 d1c2 e3e4 c2c1 e4c4 c1b2 c4d3 b2c1 d3c3 c1d1 b7c6 d1e2 c3c4 e2e1 c4e4 e1f2 e4d3 f2e1 d3e3 e1d1 c6d5 d1c2 e3e4 c2c1 e4c4 c1b2 c4d3 b2c1 d3c3 c1d1 d5e4 d1e2 c3e3 e2d1 e4d3 d1c1 e3d2" },
      { goal: "Win", placement: "8/8/8/8/1K6/8/pk6/4Q3", moves: "e1d1 a2a1q d1d2 b2b1 b4b3 a1a4 b3a4" },
      { goal: "Draw or win", placement: "8/2P5/1K6/5q2/8/8/8/7k", moves: "b6b7 f5b5 b7a8 b5c6 a8b8 c6b6 b8a8 b6c7" },
      { goal: "Draw or win", placement: "2K5/P7/8/3q4/8/8/8/7k", moves: "c8b8 d5g8 b8b7 g8d5 b7b8 d5g8 b8b7 g8d5 b7b8" },
      { goal: "Win", placement: "8/3Q4/8/8/3K4/5k2/6pp/8", moves: "d7h3 f3f2 h3h2 f2f3 h2h3 f3f4 h3g2" },
    ],
  },
  {
    group: "Imbalances",
    name: "Rook vs Minor Piece",
    positions: [
      { goal: "Win", placement: "6k1/8/1b4K1/8/8/8/7R/8", moves: "h2b2 b6c7 b2c2 c7d8 c2c8 g8f8 c8d8" },
      { goal: "Draw or win", placement: "8/8/8/3k4/8/7r/3KB3/8", moves: "e2a6 h3h2 a6e2 h2e2 d2e2" },
      { goal: "Win", placement: "6n1/8/8/8/7K/8/4k3/3R4", moves: "d1d6 e2f3 h4g5 g8e7 g5f6 e7c8 d6a6 f3g4 f6e6 g4g5 e6d7 g5f5 d7c8" },
      { goal: "Win", placement: "8/8/1k6/6R1/7n/8/8/6K1", moves: "g1f2 b6c7 f2g3 c7d7 g3h4" },
      { goal: "Draw or win", placement: "8/8/4k3/8/2K2B2/8/8/1r6", moves: "c4c3 b1b6 f4h2 b6c6 c3d3 c6c8 d3e4 c8c4 e4f3 c4c3 f3g4 c3c4 g4f3 c4c3 f3g4 c3c4 g4f3" },
    ],
  },
  {
    group: "Imbalances",
    name: "Rook vs Two Minor Pieces",
    positions: [
      { goal: "Win", placement: "6bk/8/6K1/2R5/8/8/8/n7", moves: "c5h5 g8h7 h5h7 h8g8 h7a7 g8f8 a7a1" },
      { goal: "Draw or win", placement: "8/n7/8/3RK1b1/8/k7/8/8", moves: "d5d3 a3a2 d3f3 a7c6 e5e4 a2b2 f3f2 b2a1 f2f1 a1b2 f1f2 b2b1 f2f1 b1b2 f1f2" },
      { goal: "Win", placement: "7k/7r/5K2/7N/8/8/1B6/8", moves: "f6g6 h8g8 h5f6 g8f8 f6h7 f8e7 h7g5 e7d6 g6f5 d6d5 g5e6 d5d6 b2a3 d6d7 f5e5 d7c6 a3c5 c6b7 e5d6 b7b8 e6c7 b8b7 d6d7 b7b8 d7c6 b8c8 c5a7 c8d8 c7d5 d8e8 a7d4 e8d8 d4e5 d8c8 d5e7 c8d8 c6d6 d8e8 d6e6 e8d8 e5b8 d8e8 b8c7 e8f8 e7f5 f8e8 f5g7 e8f8 e6f6 f8g8 g7e6 g8h7 c7f4 h7g8 f6g6 g8h8 g6f7 h8h7 e6f8 h7h8 f4e5" },
      { goal: "Win", placement: "8/2B5/8/3k1K2/6B1/8/6r1/8", moves: "g4f3 d5c5 f3g2 c5d4 c7f4 d4c5 f5e5 c5b6 e5d5 b6b5 f4d6 b5b6 d5c4 b6a6 d6c7 a6a7 c4c5 a7a6 c5c6 a6a7 c7d6 a7a6 d6b4 a6a7 c6c7 a7a6 g2f1 a6a7 b4c5 a7a8 f1g2" },
      { goal: "Win", placement: "8/4k1b1/2K2n2/1P6/8/8/4P3/3R4", moves: "e2e3 f6e4 b5b6 e4d2 e3e4 d2b1 e4e5 b1d2 b6b7 d2b1 e5e6 b1d2 b7b8q" },
    ],
  },
  {
    group: "Imbalances",
    name: "Queen vs Two Rooks",
    positions: [
      { goal: "Win", placement: "6k1/6q1/4K3/8/8/8/R7/2R5", moves: "a2a8 g8h7 c1h1 h7g6 h1g1 g6h7 g1g7" },
      { goal: "Draw or win", placement: "2k5/rr6/8/4Q3/3K4/8/8/8", moves: "e5f5 c8d8 f5f6 d8c8 f6f5 c8b8 f5f4 b8c8 f4f5" },
      { goal: "Win", placement: "6k1/8/8/5K2/2r5/5Q2/8/6r1", moves: "f3d5 g8h7 d5c4 g1g7 c4d4 g7f7 f5e6 h7g8 d4d5 f7g7 e6f6 g8h7 d5h1 h7g8 h1h5 g7g1 h5e8 g8h7 e8e4 h7h8 e4a8 h8h7 a8a7 h7g8 a7g1" },
      { goal: "Draw or win", placement: "8/6qk/8/6K1/8/3R4/8/1R6", moves: "g5f4 g7f6 f4e4 f6g6 e4d4 g6d6 d4e4 d6g6 e4d4 g6d6 d4e4 d6g6" },
      { goal: "Win", placement: "7Q/8/3rk3/8/8/4K3/2r5/8", moves: "h8h3 e6e5 h3h5 e5f6 h5h4 f6e6 h4e4 e6d7 e4h7 d7c6 h7c2 c6d5 c2b3 d5e5 b3b8 e5d5 b8b5 d5e6 e3e4 e6f7 b5c4 f7f6 e4f4 d6e6 c4c7 f6g6 c7c8 e6f6 f4e5 g6f7 c8d7 f7g6 d7e8 g6g7 e8e7 f6f7 e7g5 g7h7 e5e6 f7f8 g5g4 h7h6 e6e7 f8a8 g4h3 h6g5 h3g2 g5f5 g2a8" },
    ],
  },
  {
    group: "Imbalances",
    name: "Basic Imbalances",
    positions: [
      { goal: "Win", placement: "8/1k6/2b5/4K3/8/8/8/7Q", moves: "h1h7 b7b6 e5d6 b6b5 h7d3 b5b6 d3e3 b6b7 e3b3 c6b5 b3b5" },
      { goal: "Win", placement: "8/8/4kn2/8/2K5/8/8/7Q", moves: "c4d4 e6d6 h1h2 d6e6 h2e5 e6f7 e5d6 f7g7 d6e6 f6h5 e6g4 g7h6 d4e5 h5g7 e5f6 g7e8 f6e7 e8d6 e7d6" },
      { goal: "Win", placement: "k7/6b1/1P2K3/8/8/8/8/3R4", moves: "d1d7 g7d4 d7d4" },
      { goal: "Win", placement: "8/4nk2/8/2K2P2/8/8/8/7R", moves: "h1f1 f7f6 c5d4 e7c6 d4e4 c6e5 f1a1 e5d7 a1a6 f6e7 e4f4 d7c5 f5f6 e7f7 a6c6 c5e6 f4e5 e6d8 c6d6 f7e8 d6d8 e8d8 e5d6 d8e8 d6e6 e8f8 f6f7 f8g7 e6e7 g7g6 f7f8q" },
      { goal: "Win", placement: "1q6/4P2K/5P2/8/6k1/8/8/8", moves: "f6f7 b8b1 h7g7 b1b2 g7g8 g4h5 f7f8q" },
    ],
  },
  {
    group: "Imbalances",
    name: "Advanced Imbalances",
    positions: [
      { goal: "Win", placement: "4k3/8/5P2/2R5/8/1K6/8/5b2", moves: "c5c7 e8f8 b3c3 f1h3 c7e7 h3c8 c3d4 c8f5 d4d5 f5c2 e7b7 c2d3 b7b3 d3c2 b3a3 f8f7 d5e5 c2d1 a3c3 d1g4 c3c7 f7f8 f6f7 f8g7 e5d6 g7f8 c7a7 g4h5 d6e6 f8g7 a7c7 h5g6 f7f8q g7f8 e6f6 f8e8 f6g6" },
      { goal: "Win", placement: "8/8/1kP5/6R1/5n2/2K5/8/8", moves: "g5f5 f4e6 f5f6 e6c7 c3c4 c7e8 f6h6 e8c7 h6g6 c7e8 c4d5 e8c7 d5d6 c7b5 d6d7 b6c5 g6g5 c5b6 g5b5 b6b5 d7d6 b5c4 d6e5 c4c5 c6c7 c5c4 c7c8q" },
      { goal: "Win", placement: "8/8/4K3/8/5r2/8/1k2p3/7Q", moves: "h1g2 b2c3 g2e2 f4d4 e6e5 d4d7 e2f3 d7d3 f3c6 c3d2 c6b6 d3e3 e5d4 e3d3 d4e4 d2c2 b6f2 d3d2 f2c5 c2b3 c5b5 b3c3 e4e3 d2b2 b5c5 c3b3 e3d3 b3a4 c5d6 a4b3 d6f6 b2b1 f6c3 b3a2 c3e5 a2b3 e5d5 b3b2 d3d2 b1g1 d5d4 b2b3 d4g1" },
      { goal: "Win", placement: "8/1P1P4/3K4/8/8/2k5/6q1/8", moves: "d6c7 g2c2 b7b8q" },
      { goal: "Win", placement: "8/2K5/1P2r3/2b2k2/8/8/8/3Q4", moves: "b6b7 c5b6 c7d7 b6g1 d1g1 e6g6 b7b8q" },
    ],
  },
];
