import assert from "node:assert/strict";
import { test } from "node:test";

import { lessons } from "../src/openings/lessons.ts";
import { trainingStep } from "../src/openings/training.ts";
import { applyMove, createGame, notation, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

const emptyBook = { lines: [], positions: new Map() };

test("practice follows the exact selected line and recovers after undo", () => {
  const line = { name: "Pirc Defense", eco: "B07", moves: ["e2e4", "d7d6"] };
  const drill = { mode: "Practice", line, side: "black" };
  const step = game => trainingStep(emptyBook, drill, game);
  const start = createGame();
  assert.equal(step(start).status, "reply");
  assert.equal(uci(step(start).moves[0]), "e2e4");
  const white = play(start, "e2e4");
  const miss = play(white, "c7c5");
  assert.equal(step(miss).status, "miss");
  assert.equal(step(miss.previous).status, "play");
  assert.equal(uci(step(miss.previous).moves[0]), "d7d6");
  assert.equal(step(play(white, "d7d6")).status, "complete");
});

test("reactions sample within the family, prioritize the selected line and continue with approved moves", () => {
  const line = { name: "King's Indian Attack", eco: "A07", moves: ["g1f3", "d7d5", "g2g3"] };
  const other = { ...line, name: line.name + ": Symmetrical Defense", moves: ["g1f3", "g8f6", "g2g3"] };
  const variation = { ...line, name: line.name + ": French Variation", moves: ["e2e4", "e7e6", "d2d3"] };
  const start = createGame();
  const white = play(start, "g1f3");
  const black = play(white, "g8f6");
  const end = play(black, "g2g3");
  const move = (uci, draws, book = true) => ({ uci, white: 0, draws, black: 0, book });
  const book = {
    lines: [other, variation, line],
    positions: new Map([
      [start.key, { moves: [move("e2e4", 100), move("g1f3", 15), move("d2d4", 50)] }],
      [white.key, { moves: [move("d7d5", 75), move("g8f6", 25), move("c7c5", 200)] }],
      [black.key, { moves: [move("g2g3", 50)] }],
      [end.key, { moves: [move("g7g6", 5), move("a7a5", 1, false)] }],
    ]),
  };
  const drill = { mode: "Reactions", line, side: "white" };
  const step = (game, draw = 0) => trainingStep(book, drill, game, () => draw);
  assert.deepEqual(step(start).moves.map(uci), ["g1f3", "e2e4"]);
  assert.equal(uci(step(white, .74).moves[0]), "d7d5");
  assert.equal(uci(step(white, .76).moves[0]), "g8f6");
  assert.equal(step(play(white, "c7c5")).status, "miss");
  assert.equal(step(black).status, "play");
  assert.equal(uci(step(end, .99).moves[0]), "g7g6");
  assert.equal(step(play(end, "g7g6")).status, "complete");
});

test("reactions stop on the fifth repetition even with more book replies", () => {
  const start = createGame();
  const moves = ["g1f3", "g8f6", "f3g1", "f6g8"];
  const line = { name: "Knight moves", eco: "A04", moves };
  const book = { lines: [line], positions: new Map() };
  const drill = { mode: "Reactions", line, side: "white" };
  let game = start;
  for (const text of moves) {
    book.positions.set(game.key, { moves: [{ uci: text, white: 0, draws: 5, black: 0, book: true }] });
    game = play(game, text);
  }
  game = play(game, ...moves, ...moves, ...moves);
  assert.equal(game.result, "Fivefold repetition");
  assert.equal(trainingStep(book, drill, game).status, "complete");
});

test("every legal order reaches the same development target", () => {
  for (const lesson of lessons.filter(l => l.mode === "Development")) {
    const drill = { mode: lesson.mode, lesson, side: lesson.side };
    const step = game => trainingStep(emptyBook, drill, game);
    const targets = new Set();
    function visit(game) {
      const { status, moves } = step(game);
      if (status === "complete") {
        targets.add(game.key);
        return 1;
      }
      assert.ok(moves.length);
      return moves.reduce((count, move) => count + visit(applyMove(game, move)), 0);
    }
    assert.ok(visit(createGame()) > 1, lesson.name);
    assert.equal(targets.size, 1, lesson.name);
    assert.equal(step(play(createGame(), "a2a3")).status, "miss");
  }
});

test("every curated line has legal replies, a player move and a completion note", () => {
  for (const lesson of lessons) {
    const drill = { mode: lesson.mode, lesson, side: lesson.side };
    for (const line of lesson.lines) {
      let game = createGame();
      let played = false;
      for (const expected of line.split(" ")) {
        const turn = game.position.turn === drill.side ? "play" : "reply";
        const moves = new Set();
        for (let i = 0; i < lesson.lines.length; i++) {
          const step = trainingStep(emptyBook, drill, game, () => i / lesson.lines.length);
          assert.equal(step.status, turn, line);
          for (const move of step.moves) moves.add(move);
        }
        const move = Array.from(moves).find(m => notation(game, m) === expected);
        assert.ok(move, expected + " in " + line);
        if (turn === "play") played = true;
        game = applyMove(game, move);
        assert.ok(game, line);
      }
      assert.ok(played);
      const end = trainingStep(emptyBook, drill, game);
      assert.equal(end.status, "complete", line);
      assert.equal(end.note, lesson.takeaway);
      if (lesson.name.endsWith("’s mate") && lesson.side === "white") assert.equal(game.result, "Checkmate");
    }
  }
});
