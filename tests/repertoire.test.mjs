import assert from "node:assert/strict";
import { test } from "node:test";

import { bookEvaluation } from "../src/openings/index.ts";
import { acceptsMove, repertoireName, trainingHint } from "../src/openings/training.ts";
import { book, choices, start, trainingStep } from "./opening-fixtures.mjs";
import { play } from "./fixtures.mjs";

test("White can begin with Nf3 and transpose from the flank or center", () => {
  const first = choices(start, "white");
  assert.equal(first[0], "g1f3");
  assert.ok(first.includes("e2e4"));
  assert.ok(first.includes("g2g3"));
  assert.ok(!first.includes("d2d4"));
  const lines = [
    ["g1f3", "d7d5", "g2g3", "g8f6"],
    ["g2g3", "g8f6", "g1f3", "d7d5"],
    ["g1f3", "g8f6", "g2g3", "d7d5"],
  ];
  const expected = play(start, ...lines[0]);
  for (const line of lines) {
    let game = start;
    for (const move of line) {
      if (game.position.turn === "white") assert.ok(choices(game, "white").includes(move));
      game = play(game, move);
      assert.ok(bookEvaluation(book, game), move);
    }
    assert.equal(game.key, expected.key);
    assert.deepEqual(choices(game, "white"), choices(expected, "white"));
    assert.ok(choices(game, "white").includes("f1g2"));
  }
});

test("the King's Indian Attack keeps castling and d3 in book against an early d5 and g6", () => {
  const orders = [
    ["g8f6", "d7d5", "g7g6", "f8g7"],
    ["d7d5", "g7g6", "f8g7", "g8f6"],
    ["g8f6", "g7g6", "f8g7", "d7d5"],
  ];
  for (const [first, second, third, fourth] of orders) {
    const setup = play(start, "g1f3", first, "g2g3", second, "f1g2", third);
    assert.ok(choices(setup, "white").includes("e1g1"));
    const castled = play(setup, "e1g1");
    assert.ok(bookEvaluation(book, castled));
    const reply = play(castled, fourth);
    assert.ok(choices(reply, "white").includes("d2d3"));
    assert.ok(bookEvaluation(book, play(reply, "d2d3")));
  }
});

test("the King's Indian Attack keeps g3 in book after Nc6 and punishes b6", () => {
  const knights = play(start, "g1f3", "b8c6");
  assert.equal(choices(knights, "white")[0], "g2g3");
  const flank = play(knights, "g2g3");
  assert.ok(bookEvaluation(book, flank));
  const setup = play(flank, "g8f6", "f1g2", "e7e5", "d2d3", "f8c5", "e1g1", "e8g8", "b1d2");
  assert.equal(repertoireName(book, "white", setup), "King's Indian Attack");
  const exposed = play(setup, "b7b6");
  assert.equal(bookEvaluation(book, exposed), null);
  assert.equal(repertoireName(book, "white", exposed), "King's Indian Attack · Exposed rook");
  assert.deepEqual(choices(exposed, "white"), ["f3e5"]);
  const recapture = play(exposed, "f3e5", "c6e5");
  assert.deepEqual(choices(recapture, "white"), ["g2a8"]);
  assert.equal(trainingStep("white", play(recapture, "g2a8")).status, "complete");
});

test("the French setup can start with either Nf3 or e4", () => {
  const knight = play(start, "g1f3", "e7e6");
  const pawn = play(start, "e2e4", "e7e6");
  assert.ok(choices(knight, "white").includes("e2e4"));
  assert.ok(choices(pawn, "white").includes("g1f3"));
  const a = play(knight, "e2e4", "d7d5");
  const b = play(pawn, "g1f3", "d7d5");
  assert.equal(a.key, b.key);
  assert.deepEqual(choices(a, "white"), choices(b, "white"));
  assert.ok(choices(a, "white").includes("d2d3"));
  const continuation = ["d2d3", "g8f6", "b1d2", "c7c5", "g2g3", "b8c6"];
  for (const game of [a, b]) {
    assert.equal(repertoireName(book, "white", play(game, ...continuation)), "King's Indian Attack · French · Early e4");
  }
});

test("direct transpositions work for the player and the opponent without changing the hint", () => {
  const caro = play(start, "e2e4", "c7c6", "d2d3", "d7d5");
  const knight = play(caro, "g1f3");
  assert.equal(knight.key, play(start, "g1f3", "c7c6", "e2e4", "d7d5", "d2d3").key);
  assert.equal(choices(caro, "white")[0], "b1d2");
  assert.ok(choices(caro, "white").includes("g1f3"));
  assert.ok(bookEvaluation(book, knight));

  const queenPawn = play(start, "d2d4", "d7d6");
  const pirc = play(queenPawn, "e2e4");
  assert.ok(acceptsMove(trainingStep("black", queenPawn, false), pirc.lastMove));
  assert.equal(repertoireName(book, "black", pirc), "Pirc Defense");
  assert.equal(choices(pirc, "black")[0], "g8f6");

  const attack = play(pirc, "g8f6", "b1c3", "g7g6", "f2f3", "c7c6", "c1e3");
  assert.equal(choices(attack, "black")[0], "b7b5");
  assert.ok(choices(attack, "black").includes("f8g7"));
  assert.equal(play(attack, "f8g7").key, play(pirc, "g8f6", "b1c3", "g7g6", "c1e3", "f8g7", "f2f3", "c7c6").key);
});

test("Black can develop the bishop before the knight and rejoin the same defenses", () => {
  for (const [first, second, third, fourth] of [
    ["d2d4", "c2c4", "b1c3", "e2e4"],
    ["e2e4", "d2d4", "b1c3", "g1f3"],
  ]) {
    const line = [first, "g7g6", second, "f8g7", third, "d7d6", fourth, "g8f6"];
    let game = start;
    for (const move of line) {
      if (game.position.turn === "black") assert.ok(choices(game, "black").includes(move));
      game = play(game, move);
      assert.ok(bookEvaluation(book, game), move);
    }
    const next = trainingStep("black", game);
    assert.equal(next.status, "reply");
  }
});

test("the Pirc 150 Attack hints at queenside play before castling in either move order", () => {
  const attack = play(start, "e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6", "c1e3");
  assert.equal(choices(attack, "black")[0], "c7c6");
  const early = play(attack, "c7c6", "d1d2");
  assert.equal(choices(early, "black")[0], "b7b5");
  const battery = play(attack, "f8g7", "d1d2");
  const step = trainingStep("black", battery);
  const c6 = play(battery, "c7c6").lastMove;
  assert.deepEqual(trainingHint(step, 1), { from: c6.from, to: undefined });
  assert.deepEqual(trainingHint(step, 2), { from: c6.from, to: c6.to });
  assert.ok(acceptsMove(step, play(battery, "a7a6").lastMove));
  assert.ok(acceptsMove(step, play(battery, "e8g8").lastMove));

  const longCastle = play(battery, "c7c6", "e1c1");
  assert.equal(longCastle.key, play(early, "f8g7", "e1c1").key);
  assert.equal(choices(longCastle, "black")[0], "b7b5");
  const bothCastled = play(battery, "e8g8", "e1c1");
  assert.equal(bothCastled.key, "rnbq1rk1/ppp1ppbp/3p1np1/8/3PP3/2N1B3/PPPQ1PPP/2KR1BNR b - -");
  assert.equal(choices(bothCastled, "black")[0], "c7c6");
});

test("the 150 Attack responds to White's setup across three move orders", () => {
  const pirc = play(start, "e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6");
  const replies = trainingStep("black", pirc, false);
  assert.ok(acceptsMove(replies, play(pirc, "f2f3").lastMove));
  assert.equal(choices(play(pirc, "f2f3"), "black")[0], "c7c6");
  const attack = play(pirc, "c1e3", "c7c6");
  for (const move of ["a2a4", "g1f3"]) {
    assert.equal(choices(play(attack, move), "black")[0], "f8g7");
  }
  const queenFirst = play(attack, "d1d2", "b7b5", "f2f3");
  const bishopFirst = play(attack, "f2f3", "b7b5", "d1d2");
  const pawnFirst = play(pirc, "f2f3", "c7c6", "c1e3", "b7b5", "d1d2");
  assert.equal(queenFirst.key, pawnFirst.key);
  assert.equal(bishopFirst.key, pawnFirst.key);
  assert.equal(choices(pawnFirst, "black")[0], "b8d7");
  assert.ok(choices(pawnFirst, "black").includes("d8a5"));
  const developed = play(pawnFirst, "b8d7");
  assert.equal(choices(play(developed, "g2g4"), "black")[0], "b5b4");
  assert.equal(choices(play(developed, "h2h4"), "black")[0], "h7h5");
});

test("the response to Bh6 depends on the queenside pawns and the defense of e4", () => {
  const attack = play(start, "e2e4", "g7g6", "d2d4", "f8g7", "b1c3", "d7d6", "c1e3", "g8f6", "d1d2");
  assert.equal(choices(attack, "black")[0], "c7c6");
  const bishop = play(attack, "c7c6", "e3h6");
  assert.equal(choices(bishop, "black")[0], "g7h6");
  const queen = play(bishop, "g7h6", "d2h6");
  assert.equal(choices(queen, "black")[0], "d8a5");
  const protectedCenter = play(attack, "c7c6", "f2f3", "b7b5", "e3h6");
  assert.equal(choices(protectedCenter, "black")[0], "g7h6");
  const exposedCenter = play(start, "e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6",
    "c1e3", "c7c6", "d1d2", "b7b5", "e3h6");
  assert.equal(choices(exposedCenter, "black")[0], "b5b4");
  assert.equal(choices(play(exposedCenter, "b5b4", "c3d1"), "black")[0], "f6e4");
});

test("castling stays available in the Austrian Attack and the King's Indian", () => {
  const austrian = play(start, "e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6", "f2f4", "f8g7", "g1f3");
  assert.deepEqual(choices(austrian, "black"), ["e8g8", "c7c5"]);
  const indian = play(start, "d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6");
  assert.equal(choices(play(indian, "g1f3"), "black")[0], "e8g8");
  const samisch = play(indian, "f2f3");
  assert.ok(choices(samisch, "black").includes("c7c6"));
  const delayed = play(samisch, "c7c6", "c1e3", "a7a6", "d1d2");
  assert.equal(choices(delayed, "black")[0], "b7b5");
  const panno = play(samisch, "e8g8", "c1e3", "b8c6", "g1e2", "a7a6", "d1d2");
  assert.equal(choices(panno, "black")[0], "a8b8");
  assert.equal(repertoireName(book, "black", panno), "King's Indian Defense · Sämisch · Panno");
});

test("the King's Indian hints at Na6 in the Classical and c5 against more aggressive setups", () => {
  const indian = play(start, "d2d4", "g8f6", "c2c4", "g7g6", "b1c3", "f8g7", "e2e4", "d7d6");
  const classical = play(indian, "g1f3", "e8g8", "f1e2");
  assert.equal(choices(classical, "black")[0], "b8a6");
  assert.ok(choices(classical, "black").includes("e7e5"));
  const glek = play(classical, "b8a6", "e1g1", "e7e5");
  assert.equal(glek.key, play(classical, "e7e5", "e1g1", "b8a6").key);
  assert.equal(repertoireName(book, "black", glek), "King's Indian Defense · Classical · Glek");
  assert.equal(choices(play(glek, "d4d5"), "black")[0], "a6c5");
  assert.equal(choices(play(glek, "c1e3"), "black")[0], "f6g4");
  assert.equal(choices(play(glek, "f1e1"), "black")[0], "e5d4");

  for (const line of [["f2f4", "e8g8", "g1f3"], ["f1e2", "e8g8", "c1g5"]]) {
    const moves = choices(play(indian, ...line), "black");
    assert.equal(moves[0], "c7c5");
    assert.ok(moves.includes("b8a6"));
  }
  const samisch = play(indian, "f2f3");
  assert.equal(choices(samisch, "black")[0], "e8g8");
  assert.ok(choices(samisch, "black").includes("f6d7"));
  assert.equal(choices(play(samisch, "e8g8", "c1e3"), "black")[0], "c7c5");
});

test("against the London, Re8 prepares e5 once Nbd2 blocks the d-file", () => {
  const london = play(start, "d2d4", "g8f6", "g1f3", "g7g6", "c1f4", "f8g7", "e2e3",
    "e8g8", "f1e2", "d7d6", "e1g1", "b8d7", "h2h3");
  assert.equal(choices(london, "black")[0], "f8e8");
  const ready = play(london, "f8e8");
  assert.equal(choices(play(ready, "b1d2"), "black")[0], "e7e5");
  assert.equal(choices(play(ready, "c2c3"), "black")[0], "b7b6");
});

test("the early queen attack and bishop attack call for different Pirc defenses", () => {
  const pirc = play(start, "e2e4", "d7d6");
  const queen = play(pirc, "d1h5");
  assert.deepEqual(choices(queen, "black"), ["g7g6"]);
  assert.equal(choices(play(queen, "g7g6", "h5f3"), "black")[0], "g8f6");

  const bishop = play(pirc, "f1c4", "g8f6", "b1c3", "g7g6", "d2d4", "f8g7", "e4e5");
  const trade = play(bishop, "d6e5", "d4e5", "d8d1");
  assert.notEqual(trade.checkedKing, null);
  const fork = play(trade, "e1d1", "f6g4", "f2f4", "g4f2");
  assert.notEqual(fork.checkedKing, null);
  assert.equal(trainingStep("black", fork).status, "complete");
  assert.ok(play(fork, "d1e1", "f2h1"));
});
