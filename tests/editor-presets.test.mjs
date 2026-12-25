import assert from "node:assert/strict";
import { test } from "node:test";

import { createGame, toFen } from "../src/rules/index.ts";
import { editorDraft } from "../src/ui/editor-draft.ts";
import { editorPresets } from "../src/ui/editor-presets.ts";
import { choices } from "./opening-fixtures.mjs";

test("editor presets start with Initial and all load playable drafts", () => {
  const start = createGame();
  assert.equal(editorPresets[0].fen, toFen(start.position));
  for (const preset of editorPresets) {
    const draft = editorDraft(start, start.position, preset.fen);
    assert.ok(draft.game?.moves.length, preset.name);
    assert.equal(toFen(draft.position), preset.fen);
  }
});

test("opening presets leave a repertoire move for the intended side", () => {
  for (const [preset, side] of [[editorPresets[1], "white"], [editorPresets[2], "black"], [editorPresets[3], "black"]]) {
    const game = createGame(preset.fen);
    assert.equal(game.position.turn, side);
    assert.ok(choices(game, side).length);
  }
});
