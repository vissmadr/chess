import assert from "node:assert/strict";
import { test } from "node:test";

import { readPreset, readPresets, updatePreset } from "../src/editor-presets.ts";
import { startingFen } from "../src/rules/index.ts";

const initial = { name: "Start", fen: startingFen, icon: "K" };

test("presets validate icons and keep only names, icons and normalized positions", () => {
  const fen = "8/6k1/7p/5K2/8/6P1/5P2/8 b - - 2 47";
  assert.deepEqual(readPreset({ name: "  Pawns ", fen: " " + fen, icon: "p", extra: true }),
    { name: "Pawns", fen, icon: "p" });
  assert.throws(() => readPreset({ name: "  ", fen }));
  assert.throws(() => readPreset({ name: "Incomplete", fen: "8/8" }));
  assert.throws(() => readPreset({ ...initial, icon: "X" }));
});

test("old fixed slots become an ordered list with a default icon", () => {
  const old = { name: "Preset 3", fen: startingFen };
  assert.deepEqual(readPresets([null, null, old, null, initial]), [{ ...old, icon: "N" }, initial]);
});

test("presets grow beyond six, close gaps and reject stale edits after removal", () => {
  const original = Array.from({ length: 10 }, (_, i) => ({ ...initial, name: String(i) }));
  const added = updatePreset(original, 10, null, initial);
  assert.deepEqual(added, [...original, initial]);
  const removed = updatePreset(added, 2, original[2], null);
  assert.deepEqual(removed, original.toSpliced(2, 1).concat(initial));
  assert.equal(updatePreset(removed, 2, original[2], null), undefined);
  assert.equal(updatePreset(removed, 2, null, initial), undefined);
  for (const index of [-1, 0.5, 11]) assert.throws(() => updatePreset(original, index, null, initial));
});
