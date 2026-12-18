export const personalOpening = "personalOpening";

export const groups = [
  { title: "Play as", tags: ["white", "black"] },
  { title: "Position", tags: ["opening", "middlegame", "endgame"] },
  { title: "Goal", tags: ["mate", "advantage", "crushing", "equality"] },
  { title: "Tactics", tags: [
    "fork", "sacrifice", "pin", "skewer", "deflection", "discoveredAttack", "hangingPiece",
    "advancedPawn", "promotion", "kingsideAttack", "queensideAttack", "defensiveMove",
    "quietMove", "attraction", "clearance", "exposedKing", "discoveredCheck", "doubleCheck",
    "zugzwang", "intermezzo", "trappedPiece", "enPassant", "interference", "attackingF2F7",
    "capturingDefender", "xRayAttack", "collinearMove", "castling", "underPromotion",
  ] },
  { title: "Mate distance", tags: ["mateIn1", "mateIn2", "mateIn3", "mateIn4", "mateIn5"] },
  { title: "Mate pattern", tags: [
    "backRankMate", "operaMate", "smotheredMate", "cornerMate", "pillsburysMate",
    "dovetailMate", "swallowstailMate", "killBoxMate", "epauletteMate", "hookMate", "triangleMate",
    "arabianMate", "anastasiaMate", "morphysMate", "blindSwineMate", "bodenMate", "doubleBishopMate",
    "vukovicMate", "balestraMate",
  ] },
  { title: "Endgame type", tags: [
    "pawnEndgame", "rookEndgame", "queenEndgame", "bishopEndgame", "knightEndgame", "queenRookEndgame",
  ] },
  { title: "Length", tags: ["oneMove", "short", "long", "veryLong"] },
  { title: "Players", tags: ["master", "masterVsMaster", "superGM"] },
];

const labels: Record<string, string> = {
  attackingF2F7: "Attacking f2 or f7",
  xRayAttack: "X-ray attack",
  underPromotion: "Underpromotion",
  superGM: "Super GM",
  morphysMate: "Morphy’s mate",
  crushing: "Decisive advantage",
  pillsburysMate: "Pillsbury’s mate",
  swallowstailMate: "Swallow’s tail mate",
  queenRookEndgame: "Queen and rook endgame",
  master: "Master game",
  masterVsMaster: "Master vs master",
};

export function tagLabel(tag: string) {
  return labels[tag] ?? tag.charAt(0).toUpperCase() + tag.slice(1).replace(/[A-Z0-9]/g, c => " " + c.toLowerCase());
}

export type Filters = { min: number; max: number; tags: string[]; popular: boolean };
export const ratingLimits = { min: 300, max: 3400 };
export const defaults: Filters = { min: 500, max: 1500, tags: [], popular: true };
export const batchSize = 100;
export type Puzzle = { id: string; rating: number; fen: string; moves: string };
export type PuzzlePage = { puzzles: Puzzle[]; cursor: string | null };
