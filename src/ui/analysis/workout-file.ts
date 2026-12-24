import type { Candidate } from "../../engines/types.ts";
import { readGames } from "../../pgn.ts";
import { findUciMove, uci } from "../../rules/index.ts";
import type { Color, Game } from "../../rules/index.ts";
import { decisions, summarize } from "./workout-report.ts";
import type { Scores } from "./workout-report.ts";

export type Archive = { pgn: string; player: string; side: Color; milliseconds: number };

export function writeWorkout(archive: Archive, scores: Scores) {
  const positions = [...scores].map(([game, candidates]) => [
    game.key, candidates.map(candidate => ({ ...candidate, move: uci(candidate.move) })),
  ]);
  return JSON.stringify({ version: 1, ...archive, positions });
}

function readCandidate(game: Game, value: unknown): Candidate {
  if (!value || typeof value !== "object"
    || !("move" in value) || typeof value.move !== "string"
    || !("score" in value) || typeof value.score !== "number" || !Number.isSafeInteger(value.score)
    || !("mate" in value) || typeof value.mate !== "boolean") {
    throw new Error("Invalid workout evaluation.");
  }
  const move = findUciMove(game, value.move);
  if (!move) throw new Error("Illegal workout move.");
  const candidate = { move, score: value.score, mate: value.mate };
  if (!("forcedDraw" in value)) return candidate;
  if (value.forcedDraw !== true || value.score || value.mate || game.moves.length !== 1) {
    throw new Error("Invalid workout draw.");
  }
  return { ...candidate, forcedDraw: true };
}

export function readWorkout(text: string) {
  const data: unknown = JSON.parse(text);
  if (!data || typeof data !== "object" || !("version" in data) || data.version !== 1
    || !("pgn" in data) || typeof data.pgn !== "string" || data.pgn.length > 2000000
    || !("side" in data) || (data.side !== "white" && data.side !== "black")
    || !("player" in data) || typeof data.player !== "string"
    || !("milliseconds" in data)
    || (data.milliseconds !== 1000 && data.milliseconds !== 2000)
    || !("positions" in data) || !Array.isArray(data.positions)) throw new Error("Invalid workout file.");
  const { pgn, player, side, milliseconds, positions } = data;
  const archive: Archive = { pgn, player, side, milliseconds };
  const games = readGames(pgn);
  const input = decisions(games, player, side);
  const scores: Scores = new Map();
  for (const { record } of input.selected) {
    for (const game of record.line) {
      if (game.result) continue;
      const row: unknown = positions[scores.size];
      if (!Array.isArray(row) || row[0] !== game.key || !Array.isArray(row[1]) || !row[1].length || row[1].length > 3) {
        throw new Error("Workout evaluations do not match the games.");
      }
      const candidates = row[1].map((value: unknown) => readCandidate(game, value));
      if (new Set(candidates.map(candidate => candidate.move)).size !== candidates.length) {
        throw new Error("Duplicate workout move.");
      }
      scores.set(game, candidates);
    }
  }
  if (!input.moves.size || scores.size !== positions.length) throw new Error("Invalid workout length.");
  return { games, archive, report: summarize(input, scores) };
}
