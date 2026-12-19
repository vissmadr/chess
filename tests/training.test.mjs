import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { isBookMove, openingHistory, readOpeningBook } from "../src/openings/index.ts";
import { acceptsMove, createTrainingLine, repertoireName, trainingHint } from "../src/openings/training.ts";
import { createGame, findUciMove, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

const load = name => JSON.parse(readFileSync("public/openings/" + name + ".json", "utf8"));
const book = readOpeningBook(load("lines"), load("positions"));
const start = createGame();

function trainingStep(side, game, atEnd = true, random) {
  return createTrainingLine(side, [], random).step(book, game, atEnd);
}

function choices(game, side) {
  const step = trainingStep(side, game);
  assert.equal(step.status, "play");
  return step.moves.map(uci);
}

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
      assert.ok(isBookMove(book, game), move);
    }
    assert.equal(game.key, expected.key);
    assert.deepEqual(choices(game, "white"), choices(expected, "white"));
    assert.ok(choices(game, "white").includes("f1g2"));
  }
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
  assert.ok(isBookMove(book, knight));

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

test("the first hint shows only the piece, subsequent hints include the destination", () => {
  for (const [game, side, expected] of [[start, "white", "g1f3"], [play(start, "e2e4"), "black", "d7d6"]]) {
    const step = trainingStep(side, game);
    const move = findUciMove(game, expected);
    assert.equal(trainingHint(step, 0), undefined);
    assert.deepEqual(trainingHint(step, 1), { from: move.from, to: undefined });
    assert.deepEqual(trainingHint(step, 2), { from: move.from, to: move.to });
    assert.deepEqual(trainingHint(step, 3), trainingHint(step, 2));
    const reply = trainingStep(side, play(game, expected));
    assert.equal(trainingHint(reply, 2), undefined);
  }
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
      assert.ok(isBookMove(book, game), move);
    }
    const next = trainingStep("black", game);
    assert.equal(next.status, "reply");
  }
});

test("random replies stay in the repertoire and player moves depend on the position", () => {
  const reply = (side, game, random) => {
    const step = trainingStep(side, game, true, () => random);
    assert.equal(step.status, "reply");
    return uci(step.move);
  };
  const knight = play(start, "g1f3");
  assert.notEqual(reply("white", knight, 0), reply("white", knight, .999));
  assert.notEqual(reply("black", start, 0), reply("black", start, .999));
  assert.equal(choices(play(start, "e2e4"), "black")[0], "d7d6");
  assert.equal(choices(play(start, "d2d4"), "black")[0], "g8f6");
  const pirc = play(start, "e2e4", "d7d6", "d2d4", "g8f6");
  assert.deepEqual(choices(play(pirc, "e4e5"), "black"), ["d6e5"]);
  assert.deepEqual(choices(play(pirc, "b1c3"), "black"), ["g7g6"]);
  const keres = play(knight, "d7d5", "g2g3", "c8g4", "f1g2", "g4f3");
  assert.deepEqual(choices(keres, "white"), ["g2f3"]);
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

test("restarting a repertoire line repeats its replies while review and new lines sample independently", () => {
  const knight = play(start, "g1f3");
  let draw = 0;
  const first = createTrainingLine("white", [], () => draw);
  const original = first.step(book, knight, true);
  draw = .999;
  const review = first.step(book, knight, false);
  const retry = first.step(book, play(start, "g1f3"), true);
  const next = createTrainingLine("white", [], () => draw).step(book, knight, true);
  assert.equal(review.status, "review");
  assert.equal(uci(retry.move), uci(original.move));
  assert.notEqual(uci(next.move), uci(original.move));
  assert.equal(uci(review.move), uci(next.move));
});

test("replaying a loaded or manually changed line keeps its repertoire replies", () => {
  const knight = play(start, "g1f3");
  const training = createTrainingLine("white", [start, knight, play(knight, "c7c5")], () => 0);
  const reply = atEnd => uci(training.step(book, knight, atEnd).move);
  assert.equal(reply(true), "c7c5");
  assert.equal(reply(false), "d7d5");
  assert.equal(reply(true), "c7c5");
  training.remember(play(knight, "g8f6"));
  assert.equal(reply(true), "g8f6");
  training.remember(play(knight, "a7a6"));
  assert.equal(reply(true), "d7d5");
});

test("reviewing an opponent turn allows a different reply without forcing the recorded one", () => {
  for (const [side, game, alternative] of [
    ["white", play(start, "g1f3"), "c7c5"],
    ["black", start, "e2e4"],
  ]) {
    const live = trainingStep(side, game, true, () => 0);
    const review = trainingStep(side, game, false, () => 0);
    assert.equal(live.status, "reply");
    assert.equal(review.status, "review");
    assert.equal(uci(review.move), uci(live.move));
    assert.notEqual(uci(review.move), alternative);
    assert.equal(acceptsMove(live, live.move), false);
    assert.equal(acceptsMove(review, review.move), true);
    const next = play(game, alternative);
    assert.equal(acceptsMove(review, next.lastMove), true);
    assert.equal(acceptsMove(review, play(game, side === "white" ? "a7a6" : "a2a3").lastMove), false);
    assert.equal(trainingHint(review, 1).from, review.moves[0].from);
    assert.equal(trainingHint(review, 2).to, review.moves[0].to);
    const resumed = trainingStep(side, next);
    assert.equal(resumed.status, "play");
    assert.deepEqual(trainingStep(side, next, false), resumed);
    assert.equal(trainingStep(side, play(next, uci(resumed.moves[0]))).status, "reply");
  }
});

test("completion allows free play, and going back restores practice on the same line", () => {
  const end = play(start, ...book.lines[0].moves);
  const completed = trainingStep("white", end);
  assert.equal(completed.status, "complete");
  const beyond = play(end, "a7a6");
  assert.ok(acceptsMove(completed, beyond.lastMove));
  assert.equal(trainingStep("white", beyond), undefined);
  assert.equal(trainingStep("white", play(start, "a2a3")), undefined);
  assert.equal(trainingStep("white", end, false).status, "complete");
  const earlier = trainingStep("white", end.previous, false);
  assert.equal(earlier.status, "play");
  assert.equal(acceptsMove(earlier, end.lastMove), true);
  assert.equal(acceptsMove(earlier, play(end.previous, "a2a3").lastMove), false);
});

test("every branch is reachable, legal and ends on the player's move", () => {
  for (const side of ["white", "black"]) {
    const visited = new Map();
    function visit(game, ply) {
      assert.ok(ply <= 20, game.key);
      if (visited.has(game.key)) {
        assert.equal(visited.get(game.key), ply, "Repertoire loop or inconsistent move count in " + game.key);
        return;
      }
      visited.set(game.key, ply);
      const step = trainingStep(side, game);
      const rows = book.positions.get(game.key)?.[side]?.moves ?? [];
      if (step.status === "complete") {
        assert.equal(rows.length, 0);
        assert.notEqual(game.position.turn, side);
        assert.ok(ply >= 10);
        return;
      }
      if (game.position.turn === side) {
        assert.deepEqual(choices(game, side), rows.map(row => row.uci));
      } else {
        assert.equal(step.status, "reply");
        assert.ok(rows.some(row => row.uci === uci(step.move)));
      }
      for (const row of rows) {
        const next = play(game, row.uci);
        if (game.position.turn === side) assert.ok(isBookMove(book, next), game.key + " " + row.uci);
        assert.ok(book.positions.has(next.key));
        visit(next, ply + 1);
      }
    }
    visit(start, 0);
    const menu = book.positions.get(start.key)[side].variations;
    for (const [key, position] of book.positions) {
      if (!position[side]) continue;
      assert.ok(visited.has(key), key);
      assert.ok(position[side].variations.every(line => menu.includes(line)), key);
    }
  }
});

test("the variation follows the displayed position and practice side", () => {
  const name = (side, game) => repertoireName(book, side, game);
  assert.equal(name("white", start), "King's Indian Attack");
  assert.equal(name("black", start), undefined);
  assert.equal(name("white", play(start, "a2a3")), undefined);
  const pirc = play(start, "e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6");
  assert.equal(name("black", pirc), "Pirc Defense");
  assert.equal(name("black", play(pirc, "g1f3")), "Pirc Defense · Classical");
  assert.equal(name("black", play(pirc, "f2f4")), "Pirc Defense · Austrian");
  assert.equal(name("black", play(pirc, "c1e3")), "Pirc Defense · 150 Attack");
  const alternate = play(start, "e2e4", "g7g6", "d2d4", "f8g7", "b1c3", "d7d6", "f2f4");
  assert.equal(name("black", alternate), "Pirc Defense · Austrian");
  const shared = play(start, "g1f3", "g8f6", "g2g3", "g7g6", "f1g2", "f8g7", "e1g1", "e8g8", "d2d3", "d7d6");
  assert.equal(name("white", shared), "King's Indian Attack · Symmetrical");
  assert.equal(name("black", shared), "King's Indian Defense · Réti");
});

test("replaying each Explore line keeps its replies and finishes on its named variation", () => {
  for (const line of book.lines) {
    const side = line.family === "King's Indian Attack" ? "white" : "black";
    const training = createTrainingLine(side, openingHistory(line));
    let game = start;
    for (const move of line.moves) {
      const step = training.step(book, game, true);
      game = play(game, move);
      if (step.status === "reply") assert.equal(uci(step.move), move, line.name);
      else {
        assert.equal(step.status, "play", line.name);
        assert.ok(acceptsMove(step, game.lastMove), line.name + " " + move);
      }
    }
    assert.equal(training.step(book, game, true).status, "complete", line.name);
    assert.equal(repertoireName(book, side, game), line.family + " · " + line.name);
  }
});
