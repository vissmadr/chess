import { batch, createEffect, createSignal, on, onCleanup } from "solid-js";
import { ProfileChanged } from "../local-progress.ts";
import { fetchPuzzles } from "./puzzle.ts";
import { starterPuzzles } from "./starter-puzzles.ts";
import { defaults } from "../../puzzles.ts";
import type { Filters, Puzzle } from "../../puzzles.ts";

function shuffledStarterPuzzles() {
  const puzzles: Puzzle[] = [];
  for (const puzzle of starterPuzzles) {
    const index = Math.floor(Math.random() * (puzzles.length + 1));
    puzzles.splice(index, 0, puzzle);
  }
  return puzzles;
}

export function createPuzzleSet(
  current: () => { index: number } | undefined,
  choose: (puzzle: Puzzle, index: number) => void,
  profileChanged: () => void,
) {
  const [filters, setFilters] = createSignal(defaults);
  const [puzzles, setPuzzles] = createSignal<readonly Puzzle[]>(shuffledStarterPuzzles());
  const index = () => current()?.index ?? -1;
  const remaining = () => puzzles().length - index() - 1;
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  let cursor: string | null = null;
  let controller = new AbortController();
  onCleanup(() => controller.abort());

  const [skipped, setSkipped] = createSignal(false);
  createEffect(on(current, () => setSkipped(false)));

  async function search(filters: Filters, cursor: string | null, signal: AbortSignal) {
    try {
      return await fetchPuzzles(filters, cursor, signal);
    } catch (error) {
      if (!(error instanceof ProfileChanged)) throw error;
      if (!signal.aborted) profileChanged();
    }
  }

  async function apply(filters: Filters, signal: AbortSignal): Promise<"applied" | "empty" | undefined> {
    const page = await search(filters, null, signal);
    if (!page || signal.aborted) return;
    const first = page.puzzles[0];
    if (!first) return "empty";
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
    return "applied";
  }

  async function loadMore() {
    if (!cursor || loading()) return;
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    try {
      const page = await search(filters(), cursor, signal);
      if (!page || signal.aborted) return;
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
    const target = index() + 1;
    const puzzle = puzzles()[target];
    if (!puzzle) {
      if (failed()) void loadMore();
      return;
    }
    try {
      choose(puzzle, target);
    } catch (error) {
      console.error(error);
      setSkipped(true);
      setPuzzles(items => items.filter((_, i) => i !== target));
    }
    if (remaining() <= 10 && !failed()) void loadMore();
  }

  function nextLabel() {
    if (failed() && !remaining()) return "Load more";
    if (loading() && !remaining()) return "Loading…";
    return current() ? "Next puzzle" : "Load";
  }

  return { index, remaining, skipped, filters, apply, previous, next, nextLabel, failed, loadMore };
}
