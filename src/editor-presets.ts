import { createGame, toFen, type Piece } from "./rules/index.ts";

export const editorPieces = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"] as const;
export type EditorPreset = Readonly<{ name: string; fen: string; icon: Piece }>;
export type EditorPresets = readonly EditorPreset[];
export const presetNameLength = 48;

export function readPreset(value: unknown): EditorPreset {
  if (!value || typeof value !== "object" || !("name" in value) || typeof value.name !== "string"
    || !value.name.trim() || value.name.length > presetNameLength || /[\r\n\0]/.test(value.name)
    || !("fen" in value) || typeof value.fen !== "string") throw new Error("Invalid position preset.");
  const icon = "icon" in value ? editorPieces.find(piece => piece === value.icon) : "N";
  if (!icon) throw new Error("Invalid preset icon.");
  return { name: value.name.trim(), fen: toFen(createGame(value.fen).position), icon };
}

export function readPresets(value: unknown): EditorPresets {
  if (!Array.isArray(value)) throw new Error("Invalid position presets.");
  // Older profiles used null for unoccupied slots.
  return value.filter(entry => entry !== null).map(readPreset);
}

export function updatePreset(presets: EditorPresets, index: number, previous: EditorPreset | null,
  preset: EditorPreset | null): EditorPresets | undefined {
  if (!Number.isInteger(index) || index < 0 || (!previous && !preset)) throw new Error("Invalid preset edit.");
  const current = presets[index];
  if (current?.name !== previous?.name || current?.fen !== previous?.fen || current?.icon !== previous?.icon) return;
  if (index > presets.length) throw new Error("Invalid preset index.");
  const next = [...presets];
  if (preset) next[index] = preset;
  else next.splice(index, 1);
  return next;
}
