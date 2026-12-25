import { startingFen } from "../rules/index.ts";

export const editorPresets = [
  { name: "Initial", icon: ["K", "Q"], fen: startingFen },
  {
    name: "King’s Indian · White",
    icon: ["N", "B"],
    fen: "rnbq1rk1/ppp1bppp/4pn2/3p4/8/3P1NP1/PPP1PPBP/RNBQ1RK1 w - - 1 6",
  },
  {
    name: "King’s Indian · Black",
    icon: ["n", "b"],
    fen: "rnbq1rk1/ppp1ppbp/3p1np1/8/2PPP3/2N2N2/PP2BPPP/R1BQK2R b KQ - 3 6",
  },
  {
    name: "Pirc Defense",
    icon: ["b", "p"],
    fen: "rnbq1rk1/ppp1ppbp/3p1np1/8/3PP3/2N2N2/PPP1BPPP/R1BQ1RK1 b - - 5 6",
  },
  { name: "King and Pawn", icon: ["K", "P"], fen: "4k3/8/4K3/4P3/8/8/8/8 w - - 0 1" },
  { name: "Rook Ending", icon: ["R", "P"], fen: "3K4/3P1k2/8/8/8/8/2r5/4R3 w - - 0 1" },
] as const;
