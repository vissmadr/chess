import { boardSize, squareName } from "../rules/index.ts";

export const trainingModes = ["Squares", "Files", "Ranks"] as const;
export type TrainingMode = typeof trainingModes[number];
export type CoordinateAnswer = { target: string; clicked: string };

export function crossedOptions(row: string, previous: string | null, current: string) {
  const from = previous === null ? -1 : row.indexOf(previous);
  if (from === -1) return current;
  const to = row.indexOf(current);
  return from < to ? row.slice(from + 1, to + 1) : row.slice(to, from);
}

export function coordinateLabel(mode: TrainingMode, index: number) {
  const name = squareName(index);
  if (mode === "Files") return name.charAt(0);
  if (mode === "Ranks") return name.charAt(1);
  return name;
}

export function trainingTargets(mode: TrainingMode, files: string, ranks: string) {
  if (mode === "Files") return [...files];
  if (mode === "Ranks") return [...ranks];
  const squares: string[] = [];
  for (let index = 0; index < boardSize ** 2; index++) {
    const name = squareName(index);
    if (files.includes(name.charAt(0)) && ranks.includes(name.charAt(1))) squares.push(name);
  }
  return squares;
}

export function nextTarget(targets: readonly string[], previous?: string) {
  const choices = targets.length === 1 ? targets : targets.filter(target => target !== previous);
  const target = choices[Math.floor(Math.random() * choices.length)];
  if (target === undefined) throw new Error("Coordinate training needs at least one target.");
  return target;
}

export function stopwatch(milliseconds: number) {
  const tenths = Math.floor(milliseconds / 100);
  const minutes = String(Math.floor(tenths / 600)).padStart(2, "0");
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, "0");
  return `${minutes}:${seconds}.${tenths % 10}`;
}
