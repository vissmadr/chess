import assert from "node:assert/strict";

import { applyUciMove, toFen } from "../src/rules/index.ts";

export function play(game, ...moves) {
  for (const text of moves) {
    const next = applyUciMove(game, text);
    assert.ok(next, `${text} illegal from ${toFen(game.position)}`);
    game = next;
  }
  return game;
}
