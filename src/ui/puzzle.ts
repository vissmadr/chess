import { localHeaders } from "./local-progress.ts";
import { batchSize, isCursor } from "../puzzles.ts";
import type { Filters, Puzzle, PuzzlePage } from "../puzzles.ts";
import { applyMove, createGame, findUciMove, uci } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";

export function puzzleLine(puzzle: Puzzle) {
  const line: Game[] = [];
  let game = createGame(puzzle.fen);
  for (const text of puzzle.moves.split(" ")) {
    const move = findUciMove(game, text);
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

function isPuzzle(value: unknown, filters: Filters): value is Puzzle {
  return typeof value === "object" && value !== null
    && "id" in value && typeof value.id === "string" && value.id.length > 0
    && "rating" in value && typeof value.rating === "number" && Number.isInteger(value.rating)
    && value.rating >= filters.min && value.rating <= filters.max
    && "fen" in value && typeof value.fen === "string"
    && "moves" in value && typeof value.moves === "string";
}

export async function fetchPuzzles(filters: Filters, cursor: string | null, signal: AbortSignal): Promise<PuzzlePage> {
  const params = new URLSearchParams({
    min: String(filters.min), max: String(filters.max), popular: String(filters.popular),
  });
  for (const tag of filters.tags) params.append("tag", tag);
  if (cursor) params.set("cursor", cursor);

  const response = filters.reviews
    ? await fetch("/api/progress/puzzles?" + params, { signal, headers: localHeaders })
    : await fetch("/api/puzzles?" + params, { signal });
  if (!response.ok) throw new Error(`Puzzle search failed (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("puzzles" in data) || !("cursor" in data)) {
    throw new Error("Invalid puzzle search response.");
  }
  const { puzzles, cursor: next } = data;
  const limit = filters.reviews && !cursor ? batchSize * 2 : batchSize;
  if (!Array.isArray(puzzles) || puzzles.length > limit || !puzzles.every(puzzle => isPuzzle(puzzle, filters))) {
    throw new Error("Invalid puzzle batch.");
  }
  if (next !== null && (!isCursor(next) || next === cursor || puzzles.length < batchSize)) {
    throw new Error("Invalid puzzle cursor.");
  }
  return { puzzles, cursor: next };
}
