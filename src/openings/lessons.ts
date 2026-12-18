import type { Color } from "../rules/index.ts";

export type Lesson = Readonly<{
  mode: "Development" | "Repertoire" | "Traps";
  side: Color;
  name: string;
  goal: string;
  takeaway: string;
  lines: readonly string[];
}>;

// SAN without check suffixes. Development lines give one possible order for the player's moves.
export const lessons: readonly Lesson[] = [
  {
    mode: "Development", side: "white", name: "Kingside fianchetto",
    goal: "Reach Bg2, Nf3, d3 and short castling in any legal order.",
    takeaway: "The d3 pawn supports a later e4. The knight can move to open the long diagonal.",
    lines: ["Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3"],
  },
  {
    mode: "Development", side: "black", name: "Kingside fianchetto",
    goal: "Reach Bg7, Nf6, d6 and short castling in any legal order.",
    takeaway: "Your knight attacks e4. You can challenge the center with …e5 or …c5.",
    lines: ["d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O"],
  },
  {
    mode: "Development", side: "white", name: "Italian development",
    goal: "Play e4, develop both knights to c3 and f3, put the bishop on c4 and castle short.",
    takeaway: "The bishop eyes f7 and the knights support a central break.",
    lines: ["e4 e5 Nf3 Nc6 Bc4 Bc5 Nc3 Nf6 O-O"],
  },
  {
    mode: "Development", side: "black", name: "Queen’s Gambit Declined",
    goal: "Set up pawns on d5 and e6, develop Nf6 and Be7 and castle short.",
    takeaway: "The e6 pawn backs up d5. A later …c5 can challenge White’s d4 pawn.",
    lines: ["d4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 e3 O-O"],
  },
  {
    mode: "Repertoire", side: "white", name: "Personal Opening",
    goal: "Build the King’s Indian Attack against a changing center.",
    takeaway: "With the king safe, look for a chance to play e4.",
    lines: [
      "Nf3 d5 g3 c5 Bg2 Nc6 O-O e5 d3",
      "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3",
      "Nf3 c5 g3 Nc6 Bg2 g6 O-O Bg7 d3",
      "Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3",
    ],
  },
  {
    mode: "Repertoire", side: "black", name: "Personal Opening",
    goal: "Adapt your fianchetto to White’s first move.",
    takeaway: "Against 1.e4, …d6 controls e5 before the knight goes to f6.",
    lines: [
      "e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O",
      "d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O",
      "c4 Nf6 Nc3 g6 g3 Bg7 Bg2 O-O d3 d6",
      "Nf3 Nf6 g3 g6 Bg2 Bg7 O-O O-O d3 d6",
    ],
  },
  {
    mode: "Repertoire", side: "white", name: "King’s Indian Attack against the French",
    goal: "Support e4 and develop behind the d3 pawn.",
    takeaway: "The rook supports e4 and prepares a possible e5 advance.",
    lines: ["e4 e6 d3 d5 Nd2 Nf6 Ngf3 c5 g3 Nc6 Bg2 Be7 O-O O-O Re1"],
  },
  {
    mode: "Repertoire", side: "white", name: "King’s Indian Attack against the Sicilian",
    goal: "Prepare e4 behind the kingside fianchetto.",
    takeaway: "Nbd2 supports e4 while leaving the c-pawn free to advance.",
    lines: ["Nf3 c5 g3 Nc6 Bg2 g6 O-O Bg7 d3 d6 Nbd2 Nf6 e4"],
  },
  {
    mode: "Repertoire", side: "black", name: "Pirc · early e5",
    goal: "Answer an early pawn attack on the knight.",
    takeaway: "The queen trade takes away White’s castling rights. The knight attacks e5 and f2.",
    lines: ["e4 d6 d4 Nf6 e5 dxe5 dxe5 Qxd1 Kxd1 Ng4"],
  },
  {
    mode: "Repertoire", side: "black", name: "Pirc · Classical fork",
    goal: "Exploit the bishop on c4 and the knight defending e4.",
    takeaway: "After the knight recaptures, …d5 forks both minor pieces.",
    lines: ["e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Bc4 O-O O-O Nxe4 Nxe4 d5"],
  },
  {
    mode: "Repertoire", side: "black", name: "Pirc · Austrian Attack",
    goal: "Meet White’s broad pawn center and find a retreat after e5.",
    takeaway: "The knight on d7 and the bishop on g7 both attack the advanced e5 pawn.",
    lines: ["e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O e5 Nfd7"],
  },
  {
    mode: "Repertoire", side: "black", name: "Pirc · 150 Attack",
    goal: "Finish the fianchetto and prepare counterplay after White castles long.",
    takeaway: "The c6 pawn supports …b5 against White’s king. Watch for Bh6 targeting your bishop.",
    lines: ["e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 O-O O-O-O c6"],
  },
  {
    mode: "Repertoire", side: "black", name: "Pirc · Byrne Variation",
    goal: "Challenge the bishop and delay castling while gaining queenside space.",
    takeaway: "The rook still guards h6. The b-pawn can advance against the castled king.",
    lines: ["e4 d6 d4 Nf6 Nc3 g6 Bg5 Bg7 Qd2 h6 Be3 c6 f3 b5 O-O-O Nbd7"],
  },
  {
    mode: "Repertoire", side: "black", name: "King’s Indian · closed center",
    goal: "Challenge White’s center and regroup after d5.",
    takeaway: "The knight on e7 supports a later …f5 once the f6 knight moves.",
    lines: ["d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7"],
  },
  {
    mode: "Traps", side: "white", name: "Scholar’s mate",
    goal: "Coordinate two attacks on the same weak square.",
    takeaway: "The bishop protects the queen on f7. Developing the knight came one move too late.",
    lines: ["e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7"],
  },
  {
    mode: "Traps", side: "black", name: "Stop Scholar’s mate",
    goal: "Defend e5, chase the queen and block the renewed threat on f7.",
    takeaway: "The knight now blocks the queen’s path from f3 to f7.",
    lines: ["e4 e5 Qh5 Nc6 Bc4 g6 Qf3 Nf6"],
  },
  {
    mode: "Traps", side: "white", name: "Légal’s mate",
    goal: "Break the pin and finish with three minor pieces.",
    takeaway: "Taking the queen left the black king boxed in by two knights and a bishop.",
    lines: ["e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7 Ke7 Nd5"],
  },
  {
    mode: "Traps", side: "black", name: "Elephant Trap",
    goal: "Break the pin on the f6 knight and use a forcing check to recover the queen.",
    takeaway: "The bishop check forces White’s queen onto d2. Black finishes a piece ahead.",
    lines: ["d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 Nxd5 Nxd5 Bxd8 Bb4 Qd2 Bxd2 Kxd2 Kxd8"],
  },
  {
    mode: "Traps", side: "white", name: "Avoid the Elephant Trap",
    goal: "Resist grabbing a second pawn and support the center.",
    takeaway: "The f6 knight can move because …Bb4+ would recover the queen. The e3 pawn frees your bishop.",
    lines: ["d4 d5 c4 e6 Nc3 Nf6 Bg5 Nbd7 cxd5 exd5 e3"],
  },
  {
    mode: "Traps", side: "black", name: "Noah’s Ark Trap",
    goal: "Gain a tempo on the queen and trap the Spanish bishop.",
    takeaway: "The c4 pawn attacks b3. Black’s pawns cover a4 and c4, and White blocks a2 and c2.",
    lines: ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 d6 d4 Nxd4 Nxd4 exd4 Qxd4 c5 Qd5 c4"],
  },
  {
    mode: "Traps", side: "white", name: "Escape Noah’s Ark",
    goal: "Give the Spanish bishop a retreat before opening the center.",
    takeaway: "The bishop can retreat to c2 if Black advances the c-pawn.",
    lines: ["e4 e5 Nf3 Nc6 Bb5 a6 Ba4 b5 Bb3 d6 c3"],
  },
];
