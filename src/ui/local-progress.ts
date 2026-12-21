import { isProgramSetup, passes } from "../program.ts";
import type { Program, ProgramSetup } from "../program.ts";
import { isPuzzle } from "../puzzles.ts";
import { isBookmark } from "../practice-bookmark.ts";
import type { Bookmark } from "../practice-bookmark.ts";
import { isCount, isResultId, isPuzzleProgress, maxChartBars } from "../progress.ts";
import type { Period, PuzzleScore, Result, Stats } from "../progress.ts";

export function localPlay() {
  return ["localhost", "127.0.0.1", "[::1]"].includes(location.hostname);
}

export const localHeaders: Record<string, string> = { "X-Chess-Local": "1" };
export type Profile = { name: string; bookmark: Bookmark | null };

export async function loadProfile(): Promise<Profile | null | undefined> {
  if (!localPlay()) return;
  const response = await fetch("/api/progress/profile", { headers: localHeaders });
  if (response.status === 204) return null;
  if (!response.ok) throw new Error("Could not open the local profile.");
  const data: unknown = await response.json();
  if (!data || typeof data !== "object" || !("token" in data) || !isResultId(data.token)
    || !("name" in data) || typeof data.name !== "string"
    || !("bookmark" in data) || (data.bookmark !== null && !isBookmark(data.bookmark))) {
    throw new Error("Invalid profile.");
  }
  localHeaders["X-Chess-Profile"] = data.token;
  return { name: data.name, bookmark: data.bookmark };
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
    && "chart" in value && Array.isArray(value.chart) && value.chart.length <= maxChartBars[period]
    && value.chart.every(row => counts(row, ["from", "to", "attempts", "solved", "drills", "repertoire"])
      && row.from < row.to && Number.isFinite(new Date(row.to * 1000).getTime()) && row.solved <= row.attempts)
    && "activity" in value && Array.isArray(value.activity)
    && value.activity.every(row => counts(row, ["day", "puzzles", "solved", "drills", "repertoire", "coordinates"])
      && row.day >= 1 && row.day <= 31 && row.solved <= row.puzzles)
    && "topics" in value && Array.isArray(value.topics)
    && value.topics.every(row => isScore(row) && "topic" in row && typeof row.topic === "string")
    && "puzzles" in value && isScore(value.puzzles) && "repeats" in value.puzzles
    && isCount(value.puzzles.repeats) && value.puzzles.repeats <= value.puzzles.attempts
    && counts(value, ["drills", "repertoire"])
    && "coordinates" in value && Array.isArray(value.coordinates)
    && value.coordinates.every(row => counts(row, ["correct", "missed"])
      && typeof row.best === "number" && Number.isFinite(row.best) && row.best >= 0
      && (row.side === "white" || row.side === "black"));
}

export class ProfileChanged extends Error {}

export async function fetchStats(period: Period, date: Date, signal: AbortSignal) {
  const params = new URLSearchParams({ period });
  if (period === "Calendar") {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    params.set("day", `${date.getFullYear()}-${month}-${day}`);
  }
  const response = await fetch("/api/progress?" + params, { headers: localHeaders, signal });
  if (response.status === 412) throw new ProfileChanged();
  if (!response.ok) throw new Error(`Stats unavailable (HTTP ${response.status}).`);
  const data: unknown = await response.json();
  if (!isStats(data, period)) throw new Error("Invalid training stats.");
  return data;
}

export async function postProgress(result: Result | Bookmark) {
  const body = JSON.stringify(result);
  const response = await fetch("kind" in result ? "/api/progress" : "/api/progress/bookmark", {
    method: "POST",
    headers: { ...localHeaders, "Content-Type": "application/json" },
    body,
    keepalive: body.length < 60000,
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
  } else if (!isPuzzleProgress(next) || !("puzzle" in next) || !isPuzzle(next.puzzle, value)) return false;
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
