import assert from "node:assert/strict";
import { test } from "node:test";

import { drillGame, drillResult, drills } from "../src/drills.ts";
import { claimDraw, createGame, uci } from "../src/rules/index.ts";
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

test("safe major promotions finish an attacking endgame for either side", () => {
  for (const [side, move] of [["white", "e7e8"], ["black", "e2e1"]]) {
    const pawn = session("King and pawn · Key squares", side);
    const start = drillGame(pawn);
    for (const piece of ["q", "r"]) {
      const ending = play(start, move + piece);
      assert.equal(ending.result, null);
      assert.equal(drillResult(pawn, ending), "Complete");
      assert.equal(drillResult(session("Queen", side), ending), undefined);
      assert.equal(drillResult(session("Catch the pawn", ending.position.turn), ending), undefined);
    }
    assert.equal(drillResult(pawn, play(start, move + "n")), "Try again");
  }
});

test("a hanging promotion stays live and stalemate takes precedence", () => {
  const pawn = session("King and pawn · Key squares");
  const hanging = play(createGame("8/4Pk2/8/8/8/8/8/K7 w - - 0 1"), "e7e8q");
  assert.equal(drillResult(pawn, hanging), undefined);
  assert.equal(drillResult(pawn, play(hanging, "f7e8")), "Try again");
  const start = createGame("8/k1P5/2K5/8/8/8/8/8 w - - 0 1");
  assert.equal(play(start, "c7c8q").result, "Stalemate");
  assert.equal(drillResult(pawn, play(start, "c7c8q")), "Try again");
  assert.equal(drillResult(pawn, play(start, "c7c8r")), "Complete");
});

test("pawn races require an answer to every reply including counterpromotion", () => {
  const race = session("Pawn races");
  const win = play(drillGame(race), "d6d7", "g3g2", "d7d8q");
  assert.equal(drillResult(race, win), "Complete");
  const tied = play(createGame("8/4P2k/8/8/8/8/6p1/K7 w - - 0 1"), "e7e8q");
  assert.equal(drillResult(race, tied), undefined);
});

test("taking the last pawn only finishes if the rook survives", () => {
  const rook = session("Rook against a pawn");
  const safe = createGame("1k6/8/8/8/1p6/4K3/8/1R6 w - - 0 1");
  const hanging = createGame("8/8/8/1k6/1p6/4K3/8/1R6 w - - 0 1");
  assert.equal(drillResult(rook, play(safe, "b1b4")), "Complete");
  assert.equal(drillResult(rook, play(hanging, "b1b4")), undefined);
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
