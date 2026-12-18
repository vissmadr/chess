import { batchSize } from "../puzzles.ts";
import type { Filters, Puzzle, PuzzlePage } from "../puzzles.ts";
import { applyMove, createGame, uci } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";

export function puzzleLine(puzzle: { id: string; fen: string; moves: string }) {
  const line: Game[] = [];
  let game = createGame(puzzle.fen);
  for (const text of puzzle.moves.split(" ")) {
    const move = game.moves.find(candidate => uci(candidate) === text);
    const next = move && applyMove(game, move);
    if (!next) throw new Error(`Invalid move ${text} in puzzle ${puzzle.id}.`);
    line.push(next);
    game = next;
  }
  if (!line.length || line.length % 2) throw new Error(`Incomplete puzzle ${puzzle.id}.`);
  return line;
}

// A legal detour leaves the solution. Moves after the last answer keep it solved.
export function solutionStep(solution: readonly Game[], played: readonly Game[], cursor: number) {
  const end = Math.min(cursor, solution.length - 1);
  for (let index = 1; index <= end; index++) {
    const expected = solution[index]?.lastMove;
    const actual = played[index]?.lastMove;
    if (!expected || !actual || uci(expected) !== uci(actual)) return -1;
  }
  return end;
}

function isPuzzle(value: unknown): value is Puzzle {
  return typeof value === "object" && value !== null
    && "id" in value && typeof value.id === "string"
    && "rating" in value && Number.isInteger(value.rating)
    && "fen" in value && typeof value.fen === "string"
    && "moves" in value && typeof value.moves === "string";
}

export async function fetchPuzzles(filters: Filters, cursor: string | null, signal: AbortSignal): Promise<PuzzlePage> {
  const params = new URLSearchParams({
    min: String(filters.min), max: String(filters.max), popular: String(filters.popular),
  });
  for (const tag of filters.tags) params.append("tag", tag);
  if (cursor) params.set("cursor", cursor);

  const response = await fetch("/api/puzzles?" + params, { signal });
  if (!response.ok) throw new Error(`Puzzle search failed (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!data || typeof data !== "object"
    || !("puzzles" in data) || !Array.isArray(data.puzzles) || data.puzzles.length > batchSize || !data.puzzles.every(isPuzzle)
    || !("cursor" in data) || !(data.cursor === null || typeof data.cursor === "string")) {
    throw new Error("Invalid puzzle search response.");
  }
  return { puzzles: data.puzzles, cursor: data.cursor };
}
