import { batchSize, groups, isCursor, isPuzzle, personalOpening, ratingLimits } from "../puzzles.ts";
import type { Filters, PuzzlePage } from "../puzzles.ts";
import { isCount, isPuzzleProgress, isResultId } from "../progress.ts";
import type { PuzzleProgress } from "../progress.ts";

const key = "chess.free-practice";
const tags = new Set([personalOpening, ...groups.flatMap(group => group.tags)]);

type AttemptState = PuzzleProgress & { id: string };
type Bookmark = PuzzlePage & { filters: Filters; attempt: AttemptState };

function isFilters(value: unknown): value is Filters {
  return !!value && typeof value === "object"
    && "min" in value && isCount(value.min) && value.min >= ratingLimits.min
    && "max" in value && isCount(value.max) && value.max <= ratingLimits.max && value.min <= value.max
    && "popular" in value && typeof value.popular === "boolean"
    && "reviews" in value && typeof value.reviews === "boolean"
    && "tags" in value && Array.isArray(value.tags) && value.tags.every(tag => tags.has(tag));
}

function isBookmark(value: unknown): value is Bookmark {
  if (!value || typeof value !== "object" || !("filters" in value) || !isFilters(value.filters)
    || !("attempt" in value) || !("cursor" in value) || !("puzzles" in value)) return false;
  const { filters, attempt, puzzles, cursor } = value;
  return isPuzzleProgress(attempt) && "id" in attempt && isResultId(attempt.id)
    && (cursor === null || isCursor(cursor))
    && Array.isArray(puzzles) && puzzles.length > 0 && puzzles.length <= batchSize * 2
    && puzzles.every(puzzle => isPuzzle(puzzle, filters));
}

export function readBookmark() {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return;
    const value: unknown = JSON.parse(saved);
    if (!isBookmark(value)) throw new Error("Invalid free practice bookmark.");
    return value;
  } catch (error) {
    console.error(error);
  }
}

export function saveBookmark(attempt: AttemptState & { solved: boolean }, filters: Filters, page: PuzzlePage, index: number) {
  try {
    if (attempt.solved) {
      if (readBookmark()?.attempt.id === attempt.id) localStorage.removeItem(key);
      return;
    }
    // Keep at most one mixed batch even after a long practice session.
    const puzzles = page.puzzles.slice(index, index + batchSize * 2);
    localStorage.setItem(key, JSON.stringify({ attempt, filters, puzzles, cursor: page.cursor }));
  } catch (error) {
    console.error(error);
  }
}
