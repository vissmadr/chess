import assert from "node:assert/strict";

import { applyMove, findUciMove, toFen } from "../src/rules/index.ts";

export function play(game, ...moves) {
  for (const text of moves) {
    const move = findUciMove(game, text);
    assert.ok(move, `${text} illegal from ${toFen(game.position)}`);
    game = applyMove(game, move);
    assert.ok(game);
  }
  return game;
}
