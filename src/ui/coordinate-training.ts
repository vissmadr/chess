import { boardSize, squareName } from "../rules/index.ts";

export type CoordinateAnswer = { target: number; clicked: number };

export function crossedOptions(row: string, previous: string | null, current: string) {
  const from = previous === null ? -1 : row.indexOf(previous);
  if (from === -1) return current;
  const to = row.indexOf(current);
  return from < to ? row.slice(from + 1, to + 1) : row.slice(to, from);
}

export function trainingSquares(files: string, ranks: string) {
  const squares: number[] = [];
  for (let index = 0; index < boardSize ** 2; index++) {
    const name = squareName(index);
    if (files.includes(name.charAt(0)) && ranks.includes(name.charAt(1))) squares.push(index);
  }
  return squares;
}

export function nextTarget(squares: readonly number[], previous?: number) {
  const choices = squares.length === 1 ? squares : squares.filter(square => square !== previous);
  const target = choices[Math.floor(Math.random() * choices.length)];
  if (target === undefined) throw new Error("Coordinate training needs at least one square.");
  return target;
}

export function stopwatch(milliseconds: number) {
  const tenths = Math.floor(milliseconds / 100);
  const minutes = String(Math.floor(tenths / 600)).padStart(2, "0");
  const seconds = String(Math.floor(tenths / 10) % 60).padStart(2, "0");
  return `${minutes}:${seconds}.${tenths % 10}`;
}
