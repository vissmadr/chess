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
    && "puzzles" in value && counts(value.puzzles, ["attempts", "clean", "assisted", "repeats", "averageMs"])
    && "drills" in value && Array.isArray(value.drills)
    && value.drills.every(row => counts(row, ["attempts", "complete"]) && typeof row.name === "string")
    && "coordinates" in value && Array.isArray(value.coordinates)
    && value.coordinates.every(row => counts(row, ["correct", "missed", "elapsedMs", "best"])
      && (row.side === "white" || row.side === "black"));
}

export async function fetchStats(period: Period, signal: AbortSignal) {
  const response = await fetch("/api/progress?" + new URLSearchParams({ period }), { headers: localHeaders, signal });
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
