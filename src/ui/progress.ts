import { createEffect, createSignal, onCleanup, untrack } from "solid-js";
import { isTool, type Tool } from "../tools.ts";
import type { Result, SaveResult } from "../progress.ts";
import { localPlay, postProgress, ProfileChanged } from "./local-progress.ts";
import type { Profile } from "./local-progress.ts";

const tabKey = "chess.lastTab";

export function initialTab(profile: Profile | null | undefined): Tool {
  if (profile) return profile.lastTab ?? "Settings";
  try {
    const tab = localStorage.getItem(tabKey);
    if (isTool(tab) && tab !== "Programs") return tab;
  } catch (error) {
    console.warn("Could not read the last tab.", error);
  }
  return "Settings";
}

export type Progress = ReturnType<typeof createProgress>;

export function createProgress(profile: Profile | null | undefined) {
  const [today, setToday] = createSignal(new Date());
  const [status, setStatus] = createSignal<"synced" | "saving" | "failed">("synced");
  const [revision, setRevision] = createSignal(0);
  const [stale, setStale] = createSignal(false);
  const synced = () => status() === "synced" && !stale();
  const unsaved = () => status() === "failed";
  const pending: (Result | Tool)[] = [];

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
      while (pending[0] && !stale()) {
        await postProgress(pending[0]);
        if (typeof pending[0] !== "string") resultsChanged = true;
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

  function enqueue(result: Result | Tool) {
    untrack(() => {
      if (stale()) return;
      const lastInFlight = pending.length === 1 && status() === "saving";
      if (!lastInFlight && typeof result === "string" && typeof pending.at(-1) === "string") pending.pop();
      pending.push(result);
      void flush();
    });
  }

  function saveTab(tab: Tool) {
    if (profile) return enqueue(tab);
    try {
      localStorage.setItem(tabKey, tab);
    } catch (error) {
      console.warn("Could not save the last tab.", error);
    }
  }

  const save: SaveResult | undefined = profile ? enqueue : undefined;
  return { profile, saveTab, save, flush, revision, synced, unsaved, stale, setStale, today };
}
