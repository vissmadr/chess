import type { Game, LegalMove, Move } from "../rules/index.ts";

export type EngineReply = Readonly<{ move: Move } | { claim: true }>;
export type EngineSearch = (game: Game, signal: AbortSignal) => Promise<EngineReply>;
// Endgame scores are relative to the side choosing the move.
export type EndgameReply = Readonly<{
  next: Game;
  forcedLoss: boolean;
  forcedWin: boolean;
  scoreCp: number | undefined;
}>;
export type EndgameSearch = (game: Game, signal: AbortSignal) => Promise<EndgameReply>;

export type Candidate = Readonly<{
  move: LegalMove;
  // Positive scores favor White. Mate distances are signed moves.
  score: number;
  mate: boolean;
  forcedDraw?: true;
}>;
export type Evaluate = (game: Game, milliseconds: number, signal: AbortSignal) => Promise<readonly Candidate[]>;

type EnginePreset = Readonly<{
  label: string;
  search: EngineSearch;
}>;

type ComputerOptions = Readonly<{
  endgameSearch: EndgameSearch;
  presets: readonly EnginePreset[];
  defaultIndex: number;
}>;

export type Engine = Readonly<{
  id: string;
  label: string;
  evaluate: Evaluate;
  configure: (milliseconds: number) => ComputerOptions;
}>;

export type Engines = readonly [Engine, ...Engine[]];
