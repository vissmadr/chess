import assert from "node:assert/strict";
import { test } from "node:test";

import { applyMove, createGame, notation, uci } from "../src/rules/index.ts";
import { moveMark, reviewCards, reviewLine } from "../src/ui/analysis/game-analysis.ts";
import { book as openings } from "./opening-fixtures.mjs";
import { play } from "./fixtures.mjs";

function result(game, score) {
  return [{ move: game.moves[0], mate: false, score }];
}

const bookScores = { before: 25, after: 12 };

function openingBook(...moves) {
  const positions = new Map();
  for (const game of moves) {
    const move = { uci: uci(game.lastMove), white: 100, draws: 100, black: 100, book: bookScores };
    positions.set(game.previous.key, { moves: [move] });
  }
  return { positions, lines: [] };
}

test("analysis plots stored book scores and waits for a live baseline to grade the deviation", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "e7e5");
  const line = [start, white, black];
  const results = new WeakMap();
  const book = openingBook(white, black);
  book.positions.get(white.key).moves[0].book = { before: 12, after: -8 };
  const review = () => reviewLine(line, results, book);
  assert.equal(review().pending.size, 0);
  assert.deepEqual(review().positions.map(p => p.quality), [undefined, "Book", "Book"]);
  assert.deepEqual(review().positions.map(p => p.score), ["+0.25", "+0.12", "−0.08"]);
  assert.ok(review().positions[0].advantage > 0);
  assert.ok(review().positions[2].advantage < 0);
  assert.deepEqual([...reviewLine(line, results, null).pending], line);

  const deviation = play(black, "e1e2");
  line.push(deviation);
  assert.equal(review().lastBook, 2);
  assert.deepEqual([...review().pending], [black, deviation]);
  results.set(deviation, result(deviation, -300));
  assert.deepEqual([...review().pending], [black]);
  assert.equal(review().positions[2].score, "−0.08");
  assert.equal(review().positions[3].quality, undefined);
  results.set(black, result(black, -300));
  assert.equal(review().positions[2].quality, "Book");
  assert.equal(review().positions[2].score, "−3.00");
  assert.equal(review().positions[3].quality, "Good");
  assert.equal(review().pending.size, 0);
  results.set(black, [{ move: deviation.lastMove, score: -300, mate: false }]);
  assert.equal(review().positions[3].quality, "Best");
  line.pop();
  assert.equal(review().positions[2].score, "−0.08");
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
  assert.equal(partial.lastBook, 2);
  assert.deepEqual([...partial.pending], [reply, continuation]);
  assert.deepEqual(partial.positions.map(p => p.quality), [undefined, "Book", "Book", "Good", undefined, undefined]);
  results.set(reply, result(reply, 0));
  results.set(continuation, result(continuation, 0));
  const review = reviewLine(line, results, book);
  assert.equal(review.pending.size, 0);
  assert.deepEqual(review.positions.map(p => p.quality), [undefined, "Book", "Book", "Good", "Good", "Good"]);
});

test("analysis schedules each position once and publishes grades as out-of-order results arrive", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const line = [start, white, black];
  const results = new WeakMap();
  const empty = { positions: line.map(() => ({ quality: undefined })), pending: new Set(line), lastBook: 0 };
  assert.deepEqual(reviewLine(line, results), empty);

  results.set(black, result(black, 20));
  assert.deepEqual([...reviewLine(line, results).pending], [start, white]);
  results.set(white, result(white, 10));
  const partial = reviewLine(line, results);
  assert.deepEqual([...partial.pending], [start]);
  assert.deepEqual(partial.positions.map(p => p.quality), [undefined, undefined, "Good"]);
  assert.deepEqual(partial.positions.map(p => p.score), [undefined, "+0.10", "+0.20"]);

  results.set(start, result(start, 15));
  const finished = reviewLine(line, results);
  assert.equal(finished.pending.size, 0);
  assert.deepEqual(finished.positions.map(p => p.score), ["+0.15", "+0.10", "+0.20"]);
  assert.deepEqual(reviewLine(line, new WeakMap()), empty);

  const branch = play(white, "e7e5");
  const branched = reviewLine([start, white, branch], results);
  assert.deepEqual([...branched.pending], [branch]);
  assert.deepEqual(branched.positions.slice(0, 2), finished.positions.slice(0, 2));
  assert.deepEqual(branched.positions[2], { quality: undefined });

  const next = play(black, "g1f3");
  const extended = reviewLine([...line, next], results);
  assert.deepEqual([...extended.pending], [next]);
  assert.deepEqual(extended.positions.slice(0, 3), finished.positions);
  assert.deepEqual(extended.positions[3], { quality: undefined });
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
  results.set(start, [{ move: white.lastMove, score: 300, mate: false }]);
  assert.deepEqual(grades(), [undefined, "Best", "Good"]);
});

test("checkmate and draws finish the graph without another search", () => {
  const before = play(createGame(), "f2f3", "e7e5", "g2g4");
  const mate = play(before, "d8h4");
  assert.deepEqual([...reviewLine([before, mate], new WeakMap()).pending], [before]);
  const results = new WeakMap([[before, [{ move: mate.lastMove, score: -1, mate: true }]]]);
  const review = reviewLine([before, mate], results, openingBook(mate));
  assert.equal(review.pending.size, 0);
  assert.equal(review.positions[0].score, "−M1");
  assert.deepEqual(review.positions[1], { score: "0–1", evaluation: -Infinity, outcomes: [0, 100], advantage: -100, quality: "Best" });

  const endgame = createGame("8/8/8/8/8/2k5/8/Kr6 w - - 0 1");
  const draw = play(endgame, "a1b1");
  results.set(endgame, result(endgame, 0));
  const drawn = reviewLine([endgame, draw], results);
  assert.equal(drawn.pending.size, 0);
  assert.equal(drawn.positions[1].advantage, 0);
  assert.equal(drawn.positions[1].score, "½–½");
});

function candidate(game, move, score) {
  return { move: play(game, move).lastMove, score, mate: false };
}

test("Great requires a decisive gap to a real alternative for either color", () => {
  const start = createGame();
  for (const before of [start, play(start, "e2e4")]) {
    const white = before.position.turn === "white";
    const [move, other] = white ? ["g1f3", "d2d4"] : ["g8f6", "d7d5"];
    const after = play(before, move);
    const best = candidate(before, move, 0);
    const results = new WeakMap([[after, result(after, 0)]]);
    function grade(...others) {
      results.set(before, [best, ...others]);
      return reviewLine([before, after], results).positions[1].quality;
    }
    assert.equal(grade(), "Best");
    assert.equal(grade(candidate(before, other, white ? -30 : 30)), "Best");
    const worse = candidate(before, other, white ? -200 : 200);
    assert.equal(grade(worse), "Great");
    assert.equal(moveMark(grade(worse)), "!");
    results.set(after, result(after, white ? -150 : 150));
    assert.equal(grade(worse), "Best");
  }
});

test("a queen sacrifice forcing smothered mate earns Brilliant ahead of Great", () => {
  const before = createGame("5r1k/6pp/7N/r7/2Q5/8/8/4K3 w - - 0 1");
  const after = play(before, "c4g8");
  assert.equal(play(after, "f8g8", "h6f7").result, "Checkmate");
  const best = { ...candidate(before, "c4g8", 2), mate: true };
  const second = candidate(before, "c4d4", 21);
  const results = new WeakMap([[before, [best, second]], [after, [{ ...candidate(after, "f8g8", 1), mate: true }]]]);
  const position = () => reviewLine([before, after], results).positions[1];
  assert.equal(position().quality, "Brilliant");
  const [played] = reviewCards(before, after.lastMove, position(), [best, second]);
  assert.equal(played.label + moveMark(played.quality), "Qg8!!");
  second.score = 500;
  assert.equal(position().quality, "Best");
  assert.equal(moveMark(position().quality), "");
});

test("immediate material recovery rules out Brilliant even with a legal capture", () => {
  const before = play(createGame(), "e2e4", "e7e5", "g1f3", "b8c6", "f1b5", "a7a6");
  const after = play(before, "b5c6");
  const moves = [candidate(before, "b5c6", 0), candidate(before, "b5a4", 0)];
  const results = new WeakMap([[before, moves], [after, [candidate(after, "d7c6", 0)]]]);
  assert.equal(reviewLine([before, after], results).positions[1].quality, "Best");

  const defended = createGame("4k3/8/5n2/8/2P5/8/6B1/4K3 w - - 0 1");
  const offered = play(defended, "g2d5");
  const choices = [candidate(defended, "g2d5", 0), candidate(defended, "g2h3", 0)];
  results.set(defended, choices);
  results.set(offered, [candidate(offered, "f6d5", 0)]);
  assert.equal(reviewLine([defended, offered], results).positions[1].quality, "Best");
});

test("only the recapture is worth suggesting after 8...Nxe4", () => {
  const before = play(createGame(), "g1f3", "g8f6", "g2g3", "d7d5", "f1g2", "g7g6", "e1g1", "f8g7",
    "d2d3", "e8g8", "b1d2", "a7a5", "e2e4", "d5e4", "d2e4", "f6e4");
  const after = play(before, "d3e4");
  const moves = [candidate(before, "d3e4", -40), candidate(before, "a2a4", -439), candidate(before, "f1e1", -439)];
  const results = new WeakMap([[before, moves], [after, result(after, -40)]]);
  const { positions } = reviewLine([before, after], results);
  assert.equal(positions[1].quality, "Best");
  const expected = [{ label: "dxe4", quality: "Best" }];
  assert.deepEqual(reviewCards(before, after.lastMove, positions[1], moves), expected);
  assert.deepEqual(reviewCards(before, null, positions[0], moves), expected);
});

test("suggestions use the mover's perspective and stop at the played move", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const alternatives = (game, position, moves) =>
    reviewCards(game.previous, game.lastMove, position, moves).slice(1);
  const labels = (...args) => alternatives(...args).map(option => option.label);
  const first = candidate(start, "d2d4", 100);
  const second = candidate(start, "g1f3", 75);
  const played = candidate(start, "e2e4", 25);
  const choices = [first, second, played];
  assert.deepEqual(labels(white, { quality: "Inaccuracy", advantage: 0 }, choices), ["d4", "Nf3"]);
  assert.deepEqual(labels(white, { quality: "Good", advantage: 0 }, choices), ["d4", "Nf3"]);
  const best = candidate(white, "e7e5", -100);
  const worse = candidate(white, "e7e6", -25);
  assert.deepEqual(labels(black, { quality: "Mistake", advantage: 0 }, [best, worse]), ["e5"]);
  const reply = candidate(white, "c7c5", -75);
  assert.deepEqual(alternatives(black, { quality: "Good" }, [best, reply, worse]), [
    { label: "e5", quality: "Best" },
  ]);
  assert.deepEqual(labels(black, { quality: "Blunder", advantage: 80 }, [best, reply, worse]), ["e5"]);
});

test("a large centipawn advantage cannot substitute for a forced mate", () => {
  const before = play(createGame(), "f2f3", "e7e5", "g2g4");
  const mate = play(before, "d8h4");
  const best = { move: mate.lastMove, score: -1, mate: true };
  const moves = [best, candidate(before, "b8c6", -900)];
  assert.deepEqual(reviewCards(before, mate.lastMove, { quality: "Best" }, moves), [
    { label: "Qh4", quality: "Best" },
  ]);
});

test("book suggestions keep the played move and use up to three approved moves in frequency order", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const book = openingBook(white);
  const choices = () => reviewCards(start, white.lastMove, { quality: "Book" }, [], book);
  assert.deepEqual(choices(), [{ label: "e4", quality: "Book" }]);
  const rows = book.positions.get(start.key).moves;
  rows.push({ uci: "a2a3", book: null }, { uci: "d2d4", book: bookScores });
  assert.equal(choices().length, 2);
  rows.push({ uci: "g1f3", book: bookScores }, { uci: "c2c4", book: bookScores });
  assert.deepEqual(choices().map(option => option.label), ["e4", "d4", "Nf3"]);
  assert.deepEqual(reviewCards(start, null, { quality: undefined }, [], book), choices());
});

test("6.Nbd2 keeps its grade card when the book ends at 5...Be7", () => {
  const line = [createGame()];
  for (const move of ["g1f3", "g8f6", "g2g3", "d7d5", "f1g2", "c7c5", "d2d3", "e7e6", "e1g1", "f8e7"]) {
    line.push(play(line.at(-1), move));
  }
  const game = play(line.at(-1), "b1d2");
  line.push(game);
  const review = reviewLine(line, new WeakMap(), openings);
  assert.equal(review.lastBook, 10);
  assert.deepEqual([...review.pending], [game.previous, game]);
  const alternatives = [candidate(game.previous, "b1c3", 0)];
  const suggestions = score => {
    const results = new WeakMap([[game.previous, alternatives], [game, result(game, score)]]);
    const position = reviewLine(line, results, openings).positions.at(-1);
    return reviewCards(game.previous, game.lastMove, position, alternatives);
  };
  assert.deepEqual(suggestions(-40), [{ label: "Nbd2", quality: "Good" }, { label: "Nc3", quality: "Best" }]);
  assert.equal(suggestions(-400)[0].label, "Nbd2");
  assert.equal(suggestions(-400)[0].quality, "Blunder");
});

test("every legal move at a book endpoint gets a card using one live book search", () => {
  const seen = new Set();
  const sides = new Set();
  for (const [key, position] of openings.positions) {
    const start = createGame(key + " 0 1");
    for (const row of position.moves) {
      if (!row.book) continue;
      const end = play(start, row.uci);
      if (seen.has(end.key) || openings.positions.get(end.key)?.moves.some(m => m.book)) continue;
      seen.add(end.key);
      sides.add(end.position.turn);
      for (const move of end.moves) {
        const game = applyMove(end, move);
        const line = [start, end, game];
        const results = new WeakMap();
        const pending = reviewLine(line, results, openings).pending;
        assert.deepEqual([...pending], game.result ? [end] : [end, game]);
        results.set(end, result(end, 0));
        if (!game.result) results.set(game, result(game, 0));
        const position = reviewLine(line, results, openings).positions[2];
        const cards = reviewCards(game.previous, game.lastMove, position, []);
        assert.ok(position.quality);
        assert.equal(cards.length, 1, end.key);
        assert.equal(cards[0].label, notation(end, move));
        assert.ok(position.score);
        assert.ok(!("score" in cards[0]));
        assert.equal(cards[0].quality, position.quality);
      }
    }
  }
  assert.deepEqual(sides, new Set(["white", "black"]));
});

test("poor moves stay in the played card without unverified alternatives for either side", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "e7e5");
  for (const end of [white, black]) {
    const game = applyMove(end, end.moves[0]);
    const book = openingBook(end);
    for (const [loss, grade] of [[60, "Inaccuracy"], [120, "Mistake"], [400, "Blunder"]]) {
      const score = end.position.turn === "white" ? -loss : loss;
      const results = new WeakMap([[end, [{ move: end.moves[1], score: 0, mate: false }]], [game, result(game, score)]]);
      const position = reviewLine([end.previous, end, game], results, book).positions[2];
      assert.equal(position.quality, grade);
      assert.deepEqual(reviewCards(end, game.lastMove, position, []), [
        { label: notation(end, game.lastMove), quality: grade },
      ]);
    }
  }
});

test("the played card stays first and shows only the move and grade even outside the top three", () => {
  const start = createGame();
  const moves = [candidate(start, "e2e4", 40), candidate(start, "d2d4", 35), candidate(start, "c2c4", 30)];
  const labels = (move, position) => reviewCards(start, play(start, move).lastMove, position, moves).map(card => card.label);
  assert.deepEqual(labels("d2d4", { quality: undefined }), ["d4"]);
  assert.deepEqual(labels("e2e4", { quality: "Best" }), ["e4", "d4", "c4"]);
  assert.deepEqual(labels("d2d4", { quality: "Good" }), ["d4", "e4", "c4"]);
  const bad = { quality: "Blunder", score: "−4.00", advantage: -80 };
  assert.deepEqual(labels("f2f3", bad), ["f3", "e4", "d4"]);
  const good = { quality: "Good", score: "+0.24", advantage: 5 };
  assert.deepEqual(reviewCards(start, play(start, "d2d4").lastMove, good, moves)[0], { label: "d4", quality: "Good" });
  assert.deepEqual(reviewCards(start, null, { quality: undefined }, moves).map(c => c.label), ["e4", "d4", "c4"]);
});

test("a less popular book move leads its two most frequent alternatives", () => {
  const start = createGame();
  const white = play(start, "g1f3");
  const book = openingBook(white);
  book.positions.get(start.key).moves.unshift(...["e2e4", "d2d4", "c2c4"].map(uci => ({ uci, book: bookScores })));
  const cards = reviewCards(start, white.lastMove, { quality: "Book" }, [], book);
  assert.deepEqual(cards.map(card => card.label), ["Nf3", "e4", "d4"]);
  assert.ok(cards.every(card => card.quality === "Book" && !("score" in card)));
});

test("alternatives stay within 30 centipawns of the played result for both colors", () => {
  const start = createGame();
  for (const before of [start, play(start, "e2e4")]) {
    const white = before.position.turn === "white";
    const sign = white ? 1 : -1;
    const [move, close, worse] = white ? ["e2e4", "d2d4", "g1f3"] : ["e7e5", "c7c5", "g8f6"];
    const after = play(before, move);
    const cards = (scores, response) => {
      const moves = [move, close, worse].map((uci, i) => candidate(before, uci, sign * scores[i]));
      const results = new WeakMap([[before, moves], [after, result(after, sign * response)]]);
      const position = reviewLine([before, after], results).positions[1];
      return reviewCards(before, after.lastMove, position, moves).map(card => card.label);
    };
    const pair = white ? ["e4", "d4"] : ["e5", "c5"];
    assert.deepEqual(cards([20, 10, 9], 40), pair);
    assert.deepEqual(cards([900, 870, 600], 900), pair);
    assert.deepEqual(cards([20, 10, 9], 100), pair.slice(0, 1));
  }
});

test("a forced win found after the played move excludes ordinary winning scores", () => {
  const before = createGame();
  const after = play(before, "e2e4");
  const moves = [candidate(before, "e2e4", 900), candidate(before, "d2d4", 890)];
  const results = new WeakMap([[before, moves], [after, [{ move: after.moves[0], mate: true, score: 3 }]]]);
  const position = reviewLine([before, after], results).positions[1];
  assert.deepEqual(reviewCards(before, after.lastMove, position, moves), [{ label: "e4", quality: "Best" }]);
});
