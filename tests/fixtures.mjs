import assert from "node:assert/strict";

import { applyMove, squareName, toFen } from "../src/rules/index.ts";

export function uci(move) {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? "");
}

export function play(game, ...moves) {
  for (const text of moves) {
    const move = game.moves.find(candidate => uci(candidate) === text);
    assert.ok(move, `${text} illegal from ${toFen(game.position)}`);
    game = applyMove(game, move);
    assert.ok(game);
  }
  return game;
}
