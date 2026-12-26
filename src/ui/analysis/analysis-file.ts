import type { Candidate } from "../../engines/types.ts";
import { decodeTag, readGames } from "../../pgn.ts";
import { findUciMove, uci } from "../../rules/index.ts";
import type { Color, Game } from "../../rules/index.ts";
import { decisions, summarize } from "./analysis-report.ts";
import type { Scores } from "./analysis-report.ts";

export type Archive = { pgn: string; player: string; side: Color; milliseconds: number };

export function writeAnalysis(archive: Archive, scores: Scores) {
  const positions = [...scores].map(([game, candidates]) => [
    game.key, candidates.map(candidate => ({ ...candidate, move: uci(candidate.move) })),
  ]);
  return JSON.stringify({ version: 1, ...archive, positions });
}

function readCandidate(game: Game, value: unknown): Candidate {
  if (!value || typeof value !== "object"
    || !("move" in value) || typeof value.move !== "string"
    || !("score" in value) || typeof value.score !== "number" || !Number.isSafeInteger(value.score)
    || !("mate" in value) || typeof value.mate !== "boolean" || (value.mate && value.score === 0)) {
    throw new Error("Invalid saved evaluation.");
  }
  const move = findUciMove(game, value.move);
  if (!move) throw new Error("Illegal analysis move.");
  const candidate = { move, score: value.score, mate: value.mate };
  if (!("forcedDraw" in value)) return candidate;
  if (value.forcedDraw !== true || value.score || value.mate || game.moves.length !== 1) {
    throw new Error("Invalid analysis draw.");
  }
  return { ...candidate, forcedDraw: true };
}

export function readAnalysis(text: string) {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1
    || !("pgn" in data) || typeof data.pgn !== "string" || data.pgn.length > 2000000
    || !("side" in data) || (data.side !== "white" && data.side !== "black")
    || !("player" in data) || typeof data.player !== "string"
    || !("milliseconds" in data)
    || (data.milliseconds !== 1000 && data.milliseconds !== 2000)
    || !("positions" in data) || !Array.isArray(data.positions)) throw new Error("Invalid analysis file.");
  const { pgn, side, milliseconds, positions } = data;
  const games = readGames(pgn);
  // Early reports stored PGN escapes in the selected player's name.
  const player = games.some(game => game.white === data.player || game.black === data.player)
    ? data.player : decodeTag(data.player);
  const archive: Archive = { pgn, player, side, milliseconds };
  const input = decisions(games, player, side);
  const scores: Scores = new Map();
  if (!input.moves.length || input.positions.length !== positions.length) throw new Error("Invalid analysis length.");
  for (const [index, game] of input.positions.entries()) {
    const row: unknown = positions[index];
    if (!Array.isArray(row) || row[0] !== game.key || !Array.isArray(row[1]) || !row[1].length || row[1].length > 3) {
      throw new Error("Saved evaluations do not match the games.");
    }
    const candidates = row[1].map((value: unknown) => readCandidate(game, value));
    if (new Set(candidates.map(candidate => candidate.move)).size !== candidates.length) {
      throw new Error("Duplicate analysis move.");
    }
    scores.set(game, candidates);
  }
  return { games, archive, report: summarize(input, scores) };
}
