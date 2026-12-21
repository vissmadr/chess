import assert from "node:assert/strict";
import { test } from "node:test";

import { drillGame, drillResult, drills } from "../src/drills.ts";
import { claimDraw, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

function session(name, side = "white", index = 0) {
  const drill = drills.find(item => item.name === name);
  assert.ok(drill, name);
  return { drill, index, side };
}

test("every drill has five distinct playable positions with mirrored legal moves for Black", () => {
  const keys = new Set();
  const names = new Set();
  for (const drill of drills) {
    assert.ok(!names.has(drill.name));
    names.add(drill.name);
    assert.ok(drill.hint);
    assert.equal(drill.positions.length, 5);
    for (const index of drill.positions.keys()) {
      const white = drillGame({ drill, index, side: "white" });
      const black = drillGame({ drill, index, side: "black" });
      assert.equal(white.position.turn, "white");
      assert.equal(black.position.turn, "black");
      for (const game of [white, black]) {
        assert.ok(!keys.has(game.key), game.key);
        keys.add(game.key);
        assert.equal(game.result, null);
        assert.equal(game.previous, null);
        assert.equal(game.position.halfmoves, 0);
        assert.ok(game.moves.length);
      }
      const mirrored = white.moves.map(move => uci(move).replace(/[1-8]/g, rank => String(9 - Number(rank))));
      assert.deepEqual(black.moves.map(uci).sort(), mirrored.sort(), white.key);
    }
  }
  assert.throws(() => drillGame(session("Rook", "white", 5)), /Missing position for Rook/);
});

test("mate drills accept either color's checkmate and reject stalemate", () => {
  for (const [side, move] of [["white", "a1a8"], ["black", "a8a1"]]) {
    const rook = session("Rook", side);
    const start = drillGame(rook);
    assert.equal(drillResult(rook, start), undefined);
    const mate = play(start, move);
    assert.equal(drillResult(rook, mate), "Complete");
    assert.equal(drillResult(session("Philidor", side), mate), "Complete");
    assert.equal(drillResult(session("Philidor", mate.position.turn), mate), "Try again");
  }

  const minorPieces = session("Bishop and knight");
  const start = drillGame(minorPieces);
  assert.equal(drillResult(minorPieces, play(start, "d6e5")), "Complete");
  const stalemate = play(start, "d6f4");
  assert.equal(stalemate.result, "Stalemate");
  assert.equal(drillResult(minorPieces, stalemate), "Try again");
});

test("winning a pawn ending requires playing on after promotion", () => {
  const pawn = session("King and pawn · Key squares", "black");
  const start = drillGame(pawn);
  assert.equal(drillResult(pawn, play(start, "e2e1q")), undefined);
  assert.equal(drillResult(pawn, play(start, "e2e1n")), "Try again");
});

test("Lucena requires a win while Philidor accepts a claimed draw", () => {
  const lucena = session("Lucena");
  const philidor = session("Philidor");
  assert.equal(lucena.drill.goal, "Win");
  assert.equal(philidor.drill.goal, "Draw or win");
  const bridge = play(drillGame(session("Lucena", "white", 4)), "e4d4", "d1d4", "d5d4");
  assert.equal(drillResult(lucena, bridge), undefined);
  const repeat = ["a3b3", "h2g2", "b3a3", "g2h2"];
  const position = play(drillGame(philidor), ...repeat, ...repeat);
  assert.equal(drillResult(philidor, position), undefined);
  const drawn = claimDraw(position);
  assert.equal(drawn.result, "Threefold repetition");
  assert.equal(drillResult(philidor, drawn), "Complete");
  assert.equal(drillResult(lucena, drawn), "Try again");
  assert.equal(drillResult(philidor, drawn.beforeClaim), undefined);
});
