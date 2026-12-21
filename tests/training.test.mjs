import assert from "node:assert/strict";
import { test } from "node:test";

import { isBookMove, openingHistory } from "../src/openings/index.ts";
import { acceptsMove, createTrainingLine, repertoireName, trainingHint } from "../src/openings/training.ts";
import { findUciMove, uci } from "../src/rules/index.ts";
import { book, choices, start, trainingStep } from "./opening-fixtures.mjs";
import { play } from "./fixtures.mjs";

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
    const side = book.positions.get(start.key).white.variations.includes(line) ? "white" : "black";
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
