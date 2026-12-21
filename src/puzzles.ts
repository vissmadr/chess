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

const tags = new Set([personalOpening, ...groups.flatMap(group => group.tags)]);

export function isPuzzleTag(value: unknown): value is string {
  return typeof value === "string" && tags.has(value);
}

export type Filters = Readonly<{ min: number; max: number; tags: readonly string[]; popular: boolean; reviews: boolean }>;
export const ratingLimits = { min: 300, max: 3400 };
export const defaults: Filters = { min: 500, max: 1500, tags: [], popular: true, reviews: false };
export const batchSize = 100;
export type Puzzle = Readonly<{ id: string; rating: number; fen: string; moves: string }>;
export type PuzzlePage = Readonly<{ puzzles: readonly Puzzle[]; cursor: string | null }>;

export function isCursor(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,8}\.[1-9]\d{0,8}$/.test(value);
}

export function isPuzzleId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9]{1,16}$/.test(value);
}

export function isPuzzle(value: unknown, filters: Pick<Filters, "min" | "max">): value is Puzzle {
  return typeof value === "object" && value !== null
    && "id" in value && isPuzzleId(value.id)
    && "rating" in value && typeof value.rating === "number" && Number.isInteger(value.rating)
    && value.rating >= filters.min && value.rating <= filters.max
    && "fen" in value && typeof value.fen === "string"
    && "moves" in value && typeof value.moves === "string";
}
