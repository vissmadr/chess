import { isTool, type Tool } from "../tools.ts";
import { readPresets, type EditorPreset, type EditorPresets } from "../editor-presets.ts";
import { isProgramSetup, passes } from "../program.ts";
import type { Program, ProgramSetup } from "../program.ts";
import { isPuzzle, isPuzzleId } from "../puzzles.ts";
import { isCount, isResultId, isPuzzleProgress, maxChartBars } from "../progress.ts";
import type { Period, PuzzleScore, Result, Stats } from "../progress.ts";

export function localPlay() {
  return ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
}

export const localHeaders: Record<string, string> = { "X-Chess-Local": "1" };
export type Profile = { name: string; lastTab: Tool | undefined; presets: EditorPresets };

export async function loadProfile(): Promise<Profile | null | undefined> {
  if (!localPlay()) return;
  const response = await fetch("/api/progress/profile", { headers: localHeaders });
  if (response.status === 204) return null;
  if (!response.ok) throw new Error("Could not open the local profile.");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("token" in data) || !isResultId(data.token)
    || !("name" in data) || typeof data.name !== "string") {
    throw new Error("Invalid profile.");
  }
  localHeaders["X-Chess-Profile"] = data.token;
  const lastTab = "lastTab" in data && isTool(data.lastTab) ? data.lastTab : undefined;
  return { name: data.name, lastTab, presets: "presets" in data ? readPresets(data.presets) : [] };
}

export async function savePreset(index: number, previous: EditorPreset | null, preset: EditorPreset | null) {
  const response = await fetch("/api/progress/presets", {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body: JSON.stringify({ index, previous, preset }),
    keepalive: true,
  });
  if (response.status === 412) throw new ProfileChanged();
  if (!response.ok) throw new Error(`Could not save preset (HTTP ${response.status}).`);
  return readPresets(await response.json());
}

export async function selectProfile() {
  const response = await fetch("/api/progress/profile", {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body: JSON.stringify("select"),
  });
  if (response.status === 409) throw new Error(await response.text());
  if (!response.ok) throw new Error("Could not select the stats file.");
  return response.status === 204;
}

function counts(value: unknown, keys: string[]) {
  return value !== null && typeof value === "object" && keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value, key)?.value;
    return isCount(field);
  });
}

function isScore(value: unknown): value is PuzzleScore {
  return !!value && typeof value === "object"
    && "attempts" in value && isCount(value.attempts)
    && "solved" in value && isCount(value.solved) && value.solved <= value.attempts
    && "averageMs" in value && isCount(value.averageMs);
}

function isStats(value: unknown, period: Period): value is Stats {
  return !!value && typeof value === "object"
    && "chart" in value && Array.isArray(value.chart)
    && (period === "All time" ? value.chart.length > 0 && value.chart.length <= maxChartBars[period]
      : value.chart.length === maxChartBars[period])
    && value.chart.every(row => counts(row, ["from", "to", "attempts", "solved", "drills", "repertoire", "correct", "missed"])
      && row.from < row.to && Number.isFinite(new Date(row.to * 1000).getTime()) && row.solved <= row.attempts)
    && "puzzles" in value && isScore(value.puzzles) && "repeats" in value.puzzles
    && isCount(value.puzzles.repeats) && value.puzzles.repeats <= value.puzzles.attempts
    && counts(value, ["drills", "repertoire", "coordinates"]);
}

export class ProfileChanged extends Error {}

export type LoadedStats = { period: Period; data: Stats };

export async function fetchStats(period: Period, signal: AbortSignal): Promise<LoadedStats> {
  const params = new URLSearchParams({ period });
  const response = await fetch("/api/progress?" + params, { headers: localHeaders, signal });
  if (response.status === 412) throw new ProfileChanged();
  if (!response.ok) throw new Error(`Stats unavailable (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!isStats(data, period)) throw new Error("Invalid training stats.");
  return { period, data };
}

export async function postProgress(result: Result | Tool) {
  const body = JSON.stringify(result);
  const response = await fetch("/api/progress", {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body,
    keepalive: true,
  });
  if (response.status === 412) throw new ProfileChanged();
  if (response.status !== 204) throw new Error(`Could not save progress (HTTP ${response.status}).`);
}

function isProgram(value: unknown): value is Program {
  if (!isProgramSetup(value) || !("started" in value) || !isCount(value.started)
    || !("id" in value) || !isCount(value.id) || value.id < 1
    || !("done" in value) || !isCount(value.done) || value.done > value.size * passes
    || !("today" in value) || !isCount(value.today) || value.today > value.done
    || !("topics" in value) || !Array.isArray(value.topics)
    || !("rounds" in value) || !Array.isArray(value.rounds) || !("next" in value)) return false;
  const { next, rounds, done, size, topics } = value;
  let total = 0;
  for (const topic of topics) {
    if (!topic || typeof topic.name !== "string" || !topic.name.trim() || !isCount(topic.count) || !topic.count) return false;
    total += topic.count;
  }
  if (total !== size) return false;
  if (done === size * passes) {
    if (next !== null) return false;
  } else {
    if (!isPuzzleProgress(next)) return false;
    if ("missing" in next) {
      if (!isPuzzleId(next.missing) || "puzzle" in next) return false;
    } else if (!("puzzle" in next) || !isPuzzle(next.puzzle, value)) return false;
  }
  const attempts = done + (next && (next.hinted || next.mistaken) ? 1 : 0);
  if (rounds.length !== Math.ceil(attempts / size)) return false;
  for (const [index, round] of rounds.entries()) {
    if (!isScore(round) || round.attempts !== Math.min(size, attempts - index * size)
      || round.solved > done - index * size) return false;
  }
  return true;
}

export async function requestProgram(signal: AbortSignal, action?: ProgramSetup | { end: number }) {
  const url = "/api/progress/program";
  const response = action ? await fetch(url, {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body: JSON.stringify(action),
    signal,
  }) : await fetch(url, { headers: localHeaders, signal });
  if (response.status === 412) throw new ProfileChanged();
  if (response.status === 409) throw new Error(await response.text());
  if (!response.ok) throw new Error("Program unavailable. Check Vite and the puzzle catalog.");
  const data: unknown = await response.json();
  if (data !== null && !isProgram(data)) throw new Error("Invalid training program.");
  return data;
}
