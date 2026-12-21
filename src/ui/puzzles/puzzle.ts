import { localHeaders, ProfileChanged } from "../local-progress.ts";
import { batchSize, isCursor, isPuzzle } from "../../puzzles.ts";
import type { Filters, PuzzlePage } from "../../puzzles.ts";

export async function fetchPuzzles(filters: Filters, cursor: string | null, signal: AbortSignal): Promise<PuzzlePage> {
  const params = new URLSearchParams({
    min: String(filters.min), max: String(filters.max), popular: String(filters.popular),
  });
  for (const tag of filters.tags) params.append("tag", tag);
  if (cursor) params.set("cursor", cursor);

  const response = filters.reviews
    ? await fetch("/api/progress/puzzles?" + params, { signal, headers: localHeaders })
    : await fetch("/api/puzzles?" + params, { signal });
  if (filters.reviews && response.status === 412) throw new ProfileChanged();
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
