import { drills } from "./catalog.ts";

export type Score = Readonly<{ name: string; at: number; elapsed: number }>;

function isScore(value: unknown): value is Score {
  return !!value && typeof value === "object"
    && "name" in value && drills.some(drill => drill.name === value.name)
    && "at" in value && typeof value.at === "number" && Number.isFinite(new Date(value.at).getTime())
    && "elapsed" in value && typeof value.elapsed === "number" && Number.isSafeInteger(value.elapsed) && value.elapsed > 0;
}

export function readScores(text: string | null): Score[] {
  if (!text) return [];
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data) || !data.every(isScore)) throw new Error("Invalid End Games scores.");
  return data;
}

// Keep the fastest time per topic in each local day or across the whole period.
export function bestTimes(scores: readonly Score[], days: number, now: Date, daily = false) {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days + 1);
  const best = new Map<string, Score>();
  for (const score of scores) {
    if (score.at < start.getTime() || score.at > now.getTime()) continue;
    const key = daily ? score.name + new Date(score.at).toDateString() : score.name;
    const previous = best.get(key);
    if (!previous || score.elapsed < previous.elapsed) best.set(key, score);
  }
  return [...best.values()].sort((a, b) => a.elapsed - b.elapsed);
}
