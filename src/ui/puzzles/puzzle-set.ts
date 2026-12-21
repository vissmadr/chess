import { batch, createEffect, createSignal, on, onCleanup } from "solid-js";
import type { Progress } from "../progress.ts";
import type { PreviousAttempt, puzzleAttempt } from "../attempts.ts";
import { practiceBookmark } from "../../practice-bookmark.ts";
import { fetchPuzzles } from "./puzzle.ts";
import { starterPuzzles } from "./starter-puzzles.ts";
import { defaults } from "../../puzzles.ts";
import type { Filters, Puzzle, PuzzlePage } from "../../puzzles.ts";

export function createPuzzleSet(
  current: () => { index: number; attempt: ReturnType<typeof puzzleAttempt> | undefined } | undefined,
  progress: Progress,
  choose: (puzzle: Puzzle, index: number, previous?: PreviousAttempt) => void,
) {
  const saved = progress.profile?.bookmark;
  const [bookmark, setBookmark] = createSignal(saved && { index: 0, attempt: saved.attempt });
  const [filters, setFilters] = createSignal(saved?.filters ?? defaults);
  const [puzzles, setPuzzles] = createSignal<readonly Puzzle[]>(saved?.puzzles ?? starterPuzzles);
  const index = () => current()?.index ?? -1;
  const remaining = () => puzzles().length - index() - 1;
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let cursor = saved?.cursor ?? null;
  let controller = new AbortController();
  onCleanup(() => controller.abort());

  const [skipped, setSkipped] = createSignal(false);
  createEffect(on(current, () => setSkipped(false)));
  createEffect(() => {
    const puzzle = current();
    if (!puzzle?.attempt) return;
    const attempt = puzzle.attempt.state();
    setBookmark(attempt.solved ? undefined : { index: puzzle.index, attempt });
    if (attempt.solved) return;
    const page = { puzzles: puzzles(), cursor };
    progress.save?.(practiceBookmark(attempt, filters(), page, puzzle.index));
  });

  function apply(filters: Filters, page: PuzzlePage) {
    const first = page.puzzles[0];
    if (!first) throw new Error("Missing first puzzle.");
    batch(() => {
      choose(first, 0);
      controller.abort();
      controller = new AbortController();
      cursor = page.cursor;
      setLoading(false);
      setFailed(false);
      setFilters(filters);
      setPuzzles(page.puzzles);
    });
  }

  async function loadMore() {
    if (!cursor || loading()) return;
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    try {
      const page = await fetchPuzzles(filters(), cursor, signal);
      if (signal.aborted) return;
      cursor = page.cursor;
      setPuzzles(items => [...items, ...page.puzzles]);
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setFailed(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  function previous() {
    const puzzle = puzzles()[index() - 1];
    if (!puzzle) return;
    choose(puzzle, index() - 1);
  }

  function next() {
    const resume = current() ? undefined : bookmark();
    const target = resume?.index ?? index() + 1;
    const puzzle = puzzles()[target];
    if (!puzzle) return;
    try {
      choose(puzzle, target, resume?.attempt);
    } catch (error) {
      console.error(error);
      setBookmark(undefined);
      setSkipped(true);
      setPuzzles(items => items.filter((_, i) => i !== target));
    }
    if (remaining() <= 10 && !failed()) void loadMore();
  }

  function nextLabel() {
    if (loading() && !remaining()) return "Loading…";
    if (current()) return "Next puzzle";
    return bookmark() ? "Resume" : "Load";
  }

  return { index, remaining, skipped, filters, apply, previous, next, nextLabel, failed, loadMore };
}
