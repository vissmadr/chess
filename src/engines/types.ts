import type { Game, Move } from "../rules/index.ts";

export type EngineReply = Readonly<{ move: Move } | { claim: true }>;
export type EngineSearch = (game: Game, signal: AbortSignal) => Promise<EngineReply>;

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
  presets: readonly EnginePreset[];
  defaultPreset: EnginePreset;
}>;
