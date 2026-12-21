import { isProgramSetup, passes } from "../program.ts";
import type { Program, ProgramSetup } from "../program.ts";
import { isPuzzle } from "../puzzles.ts";
import type { Period, Result, Stats } from "../progress.ts";

export function localPlay() {
  return ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
}

export const localHeaders = { "X-Chess-Local": "1" };

function counts(value: unknown, keys: string[]) {
  return value !== null && typeof value === "object" && keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key)?.value;
    return typeof field === "number" && Number.isFinite(field) && field >= 0;
  });
}

function isStats(value: unknown): value is Stats {
  return !!value && typeof value === "object"
    && "activity" in value && Array.isArray(value.activity)
    && value.activity.every(row => counts(row, ["day", "puzzles", "drills", "coordinates"]))
    && "topics" in value && Array.isArray(value.topics)
    && value.topics.every(row => counts(row, ["attempts", "clean", "averageMs"]) && typeof row.topic === "string")
    && "puzzles" in value && counts(value.puzzles, ["attempts", "clean", "assisted", "repeats", "averageMs"])
    && "drills" in value && Array.isArray(value.drills)
    && value.drills.every(row => counts(row, ["attempts", "complete"]) && typeof row.name === "string")
    && "coordinates" in value && Array.isArray(value.coordinates)
    && value.coordinates.every(row => counts(row, ["correct", "missed", "elapsedMs", "best"])
      && (row.side === "white" || row.side === "black"));
}

export async function fetchStats(period: Period, date: Date, signal: AbortSignal) {
  const params = new URLSearchParams({ period });
  if (period === "Calendar") {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    params.set("day", `${date.getFullYear()}-${month}-${day}`);
  }
  const response = await fetch("/api/progress?" + params, { headers: localHeaders, signal });
  if (!response.ok) throw new Error(`Stats unavailable (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!isStats(data)) throw new Error("Invalid training stats.");
  return data;
}

export async function postResult(result: Result) {
  const response = await fetch("/api/progress", {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(result),
    keepalive: true,
  });
  if (response.status !== 204) throw new Error(`Could not save result (HTTP ${response.status}).`);
}

function isProgram(value: unknown): value is Program {
  if (!isProgramSetup(value) || !counts(value, ["id", "started", "today", "done"])
    || !("rounds" in value) || !Array.isArray(value.rounds) || value.rounds.length > passes
    || !value.rounds.every(round => counts(round, ["solved", "clean", "averageMs"]))
    || !("next" in value) || !("done" in value)) return false;
  const { next } = value;
  if (next === null) return value.done === value.size * passes;
  return typeof next === "object" && counts(next, ["elapsedMs"])
    && "hinted" in next && typeof next.hinted === "boolean"
    && "mistaken" in next && typeof next.mistaken === "boolean"
    && "puzzle" in next && isPuzzle(next.puzzle, value);
}

export async function requestProgram(signal: AbortSignal, action?: ProgramSetup | { end: number }) {
  const url = "/api/progress/program";
  const response = action ? await fetch(url, {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(action),
    signal,
  }) : await fetch(url, { headers: localHeaders, signal });
  if (response.status === 409) throw new Error(await response.text());
  if (!response.ok) throw new Error("Program unavailable. Check Vite and the puzzle catalog.");
  const data: unknown = await response.json();
  if (data !== null && !isProgram(data)) throw new Error("Invalid training program.");
  return data;
}
