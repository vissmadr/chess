import { createEffect, createSignal, onCleanup, untrack } from "solid-js";
import type { Bookmark } from "../practice-bookmark.ts";
import type { Result } from "../progress.ts";
import { localPlay, postProgress, ProfileChanged } from "./local-progress.ts";
import type { Profile } from "./local-progress.ts";

export type Progress = ReturnType<typeof createProgress>;

export function createProgress(profile: Profile | null | undefined) {
  const [today, setToday] = createSignal(new Date());
  const [status, setStatus] = createSignal<"synced" | "saving" | "failed">("synced");
  const [revision, setRevision] = createSignal(0);
  const [stale, setStale] = createSignal(false);
  const synced = () => status() === "synced";
  const unsaved = () => status() === "failed";
  const pending: (Result | Bookmark)[] = [];

  createEffect(() => {
    if (!localPlay()) return;
    const now = today();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    onCleanup(() => window.clearTimeout(timer));
  });

  async function flush() {
    if (!pending.length || status() === "saving" || stale()) return;
    setStatus("saving");
    let resultsChanged = false;
    try {
      while (pending[0]) {
        const item = pending[0];
        await postProgress(item);
        if ("kind" in item) resultsChanged = true;
        pending.shift();
      }
      setStatus("synced");
    } catch (error) {
      if (error instanceof ProfileChanged) setStale(true);
      console.error(error);
      setStatus("failed");
    } finally {
      if (resultsChanged) setRevision(n => n + 1);
    }
  }

  function save(result: Result | Bookmark) {
    pending.push(result);
    // A bookmark effect must not subscribe to the queue it writes to.
    void untrack(flush);
  }

  return { profile, save: profile ? save : undefined, flush, revision, synced, unsaved, stale, setStale, today };
}
