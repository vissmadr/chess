import assert from "node:assert/strict";
import { test } from "node:test";

import { createGame, uci } from "../src/rules/index.ts";
import { reviewLine } from "../src/ui/analysis/game-analysis.ts";
import { play } from "./fixtures.mjs";

function result(game, score) {
  return { move: game.moves[0], mate: false, score };
}

function openingBook(...moves) {
  const positions = new Map();
  for (const game of moves) {
    const move = { uci: uci(game.lastMove), white: 100, draws: 100, black: 100, book: true };
    positions.set(game.previous.key, { moves: [move] });
  }
  return { positions, lines: [] };
}

test("a book line needs no searches until a deviation needs a baseline", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "e7e5");
  const line = [start, white, black];
  const results = new WeakMap();
  const book = openingBook(white, black);
  const review = () => reviewLine(line, results, book);
  assert.equal(review().pending.size, 0);
  assert.equal(review().completed, 2);
  assert.deepEqual(review().positions, [{ quality: undefined }, { quality: "Book" }, { quality: "Book" }]);
  assert.deepEqual([...reviewLine(line, results, null).pending], line);

  const deviation = play(black, "e1e2");
  line.push(deviation);
  assert.deepEqual([...review().pending], [black, deviation]);
  assert.equal(review().completed, 2);
  results.set(black, result(black, 30));
  assert.deepEqual([...review().pending], [deviation]);
  assert.deepEqual(review().positions, []);
  results.set(deviation, result(deviation, -300));
  assert.equal(review().positions[2].quality, "Book");
  assert.equal(review().positions[2].score, "+0.30");
  assert.equal(review().positions[3].quality, "Blunder");
  assert.equal(review().pending.size, 0);
  line.pop();
  assert.equal(review().positions[2].score, undefined);
});

test("analysis keeps grading after a transposition back into theory", () => {
  const start = createGame();
  const white = play(start, "g1f3");
  const black = play(white, "d7d5");
  const transposed = play(black, "d2d4");
  const reply = play(transposed, "g8f6");
  const continuation = play(reply, "c2c4");
  const standard = play(start, "d2d4", "d7d5", "g1f3");
  const knight = play(standard, "g8f6");
  const book = openingBook(white, black, knight, play(knight, "c2c4"));
  const results = new WeakMap([[black, result(black, 0)], [transposed, result(transposed, 0)]]);
  const line = [start, white, black, transposed, reply, continuation];
  const partial = reviewLine(line, results, book);
  assert.deepEqual([...partial.pending], [reply, continuation]);
  assert.equal(partial.completed, 3);
  results.set(reply, result(reply, 0));
  results.set(continuation, result(continuation, 0));
  const review = reviewLine(line, results, book);
  assert.equal(review.pending.size, 0);
  assert.deepEqual(review.positions.map(p => p.quality), [undefined, "Book", "Book", "Good", "Good", "Good"]);
});

test("analysis schedules each position once and publishes all grades after out-of-order results", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const line = [start, white, black];
  const results = new WeakMap();
  const empty = { positions: [], pending: new Set(line), completed: 0 };
  assert.deepEqual(reviewLine(line, results), empty);

  results.set(black, result(black, 20));
  assert.deepEqual([...reviewLine(line, results).pending], [start, white]);
  results.set(white, result(white, 10));
  const partial = reviewLine(line, results);
  assert.deepEqual([...partial.pending], [start]);
  assert.equal(partial.completed, 1);
  assert.deepEqual(partial.positions, []);

  results.set(start, result(start, 15));
  const finished = reviewLine(line, results);
  assert.equal(finished.pending.size, 0);
  assert.equal(finished.completed, 2);
  assert.deepEqual(finished.positions.map(p => p.score), ["+0.15", "+0.10", "+0.20"]);
  assert.deepEqual(reviewLine(line, new WeakMap()), empty);

  const branch = play(white, "e7e5");
  assert.deepEqual([...reviewLine([start, white, branch], results).pending], [branch]);
});

test("each player is graded on lost expected points from their own side", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const line = [start, white, black];
  const results = new WeakMap([[start, result(start, 0)], [white, result(white, -300)], [black, result(black, 0)]]);
  const grades = () => reviewLine(line, results).positions.map(p => p.quality);
  assert.deepEqual(grades(), [undefined, "Blunder", "Blunder"]);
  results.set(white, result(white, 300));
  assert.deepEqual(grades(), [undefined, "Good", "Good"]);
  results.set(start, { move: white.lastMove, score: 300, mate: false });
  assert.deepEqual(grades(), [undefined, "Best", "Good"]);
});

test("checkmate and draws finish the graph without another search", () => {
  const before = play(createGame(), "f2f3", "e7e5", "g2g4");
  const mate = play(before, "d8h4");
  assert.deepEqual([...reviewLine([before, mate], new WeakMap()).pending], [before]);
  const results = new WeakMap([[before, { move: mate.lastMove, score: -1, mate: true }]]);
  const review = reviewLine([before, mate], results, openingBook(mate));
  assert.equal(review.pending.size, 0);
  assert.equal(review.completed, 1);
  assert.equal(review.positions[0].score, "−M1");
  assert.deepEqual(review.positions[1], { score: "0–1", advantage: -100, quality: "Best" });

  const endgame = createGame("8/8/8/8/8/2k5/8/Kr6 w - - 0 1");
  const draw = play(endgame, "a1b1");
  results.set(endgame, result(endgame, 0));
  const drawn = reviewLine([endgame, draw], results);
  assert.equal(drawn.pending.size, 0);
  assert.equal(drawn.positions[1].advantage, 0);
  assert.equal(drawn.positions[1].score, "½–½");
});
