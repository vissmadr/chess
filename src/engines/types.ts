import type { Game, LegalMove, Move } from "../rules/index.ts";

export type EngineReply = Readonly<{ move: Move } | { claim: true }>;
export type EngineSearch = (game: Game, signal: AbortSignal) => Promise<EngineReply>;

export type Candidate = Readonly<{
  move: LegalMove;
  // Positive scores favor White. Mate distances are signed moves.
  score: number;
  mate: boolean;
  forcedDraw?: true;
}>;
export type Analyze = (game: Game, milliseconds: number, signal: AbortSignal) => Promise<readonly Candidate[]>;

type EngineCredit = Readonly<{
  name: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
}>;

export type EnginePreset = Readonly<{
  id: string;
  label: string;
  search: EngineSearch;
  credit?: EngineCredit;
}>;

export type ComputerOptions = Readonly<{
  analyze: Analyze;
  presets: readonly EnginePreset[];
  defaultPreset: EnginePreset;
}>;
