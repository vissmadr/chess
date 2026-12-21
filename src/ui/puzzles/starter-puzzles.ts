import type { Puzzle } from "../../puzzles.ts";

// Lichess puzzle database (CC0).
export const starterPuzzles: [Puzzle, ...Puzzle[]] = [
  {
    id: "02LWp",
    rating: 622,
    fen: "rr6/Q4Rp1/k3p2q/2Bp4/P6p/7P/2P3P1/6K1 b - - 0 27",
    moves: "a8a7 f7a7",
  },
  {
    id: "02T7b",
    rating: 805,
    fen: "8/2k5/1b1p1p2/p1PQ1P2/1p1PP3/1P5q/6R1/5R1K w - - 8 39",
    moves: "g2h2 h3f1",
  },
  {
    id: "00cud",
    rating: 989,
    fen: "8/5p2/6p1/1p1N1k2/1PbK4/2P3P1/8/8 b - - 0 48",
    moves: "c4f1 d5e3 f5e6 e3f1",
  },
  {
    id: "01pl8",
    rating: 1069,
    fen: "3r4/pR1N2p1/2p2p1k/4p2p/2B1Pn1N/1P6/P1P2PPP/3R2K1 w - - 4 31",
    moves: "d7f6 d8d1 c4f1 f4e2 g1h1 d1f1",
  },
  {
    id: "04coX",
    rating: 1307,
    fen: "6k1/1p1b1pp1/p2P3p/8/3P2P1/1P5P/1r3P2/2R3K1 b - - 2 28",
    moves: "d7c6 c1c6 b7c6 d6d7",
  },
  {
    id: "01Gqt",
    rating: 1393,
    fen: "4Q3/6bk/6pp/pp6/8/3qBP1P/PP6/K1R5 w - - 0 37",
    moves: "a2a3 d3a3 a1b1 a3b2",
  },
];
