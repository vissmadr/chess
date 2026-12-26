import type { Game, LegalMove, Move } from "../rules/index.ts";

export type EngineReply = Readonly<{ move: Move } | { claim: true }>;
export type EngineSearch = (game: Game, signal: AbortSignal) => Promise<EngineReply>;
export type EndgameSearch = (game: Game, signal: AbortSignal) => Promise<{ next: Game; forcedLoss: boolean }>;

export type Candidate = Readonly<{
  move: LegalMove;
  // Positive scores favor White. Mate distances are signed moves.
  score: number;
  mate: boolean;
  forcedDraw?: true;
}>;
export type Evaluate = (game: Game, milliseconds: number, signal: AbortSignal) => Promise<readonly Candidate[]>;

export type EnginePreset = Readonly<{
  label: string;
  search: EngineSearch;
}>;

export type ComputerOptions = Readonly<{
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
