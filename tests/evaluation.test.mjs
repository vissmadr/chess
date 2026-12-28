import assert from "node:assert/strict";
import { test } from "node:test";

import { readPgn } from "../src/pgn.ts";
import { applyMove, claimDraw, createGame, lastMoveText, uci } from "../src/rules/index.ts";
import { isStandardStart, replyCards, reviewCards, reviewLine, reviewQueue, reviewSearches, startingEvaluation } from "../src/ui/evaluation/game-evaluation.ts";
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

test("rewinding identifies the standard start while preserving graded history", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const line = [start, white];
  const review = reviewLine(line, new WeakMap(), openingBook(white));
  assert.equal(isStandardStart(line[1]), false);
  assert.equal(isStandardStart(line[0]), true);
  assert.equal(review.positions[1].quality, "Book");
});

test("the depth-50 starting estimate is specific to the standard board and separate from grading", () => {
  const start = createGame();
  const after = play(start, "g2g4");
  const results = new WeakMap([[start, [candidate(start, "e2e4", 100)]]]);
  assert.equal(reviewLine([start, after], results).positions[0].score, "+1.00");
  assert.deepEqual(startingEvaluation(start), {
    score: "+0.21", outcomes: [22, 17], advantage: 5, quality: undefined,
  });
  assert.equal(startingEvaluation(after), undefined);
});

test("evaluation waits for the first move on the standard starting board", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const results = new WeakMap();
  const idle = { positions: [], pending: new Set() };
  assert.deepEqual(reviewLine([start], results), idle);
  assert.deepEqual(reviewLine([start], results, openings), idle);
  assert.deepEqual([...reviewLine([start, white], results).pending], [start, white]);
  results.set(start, result(start, 38));
  assert.deepEqual(reviewLine([start], results, openings), idle);
});

test("evaluation scores a standalone board and reuses it when play continues", () => {
  const start = createGame("rr6/Q4Rp1/k3p2q/2Bp4/P6p/7P/2P3P1/6K1 b - - 0 27");
  const puzzle = play(start, "a8a7");
  const mate = play(puzzle, "f7a7");
  const results = new WeakMap();
  for (const board of [start, puzzle]) {
    assert.deepEqual([...reviewLine([board], results, openings).pending], [board]);
  }

  const candidates = [{ move: mate.lastMove, score: 1, mate: true }];
  results.set(puzzle, candidates);
  const review = reviewLine([puzzle], results, openings);
  assert.equal(review.pending.size, 0);
  const [position] = review.positions;
  assert.equal(position.quality, undefined);
  assert.equal(position.score, "+M1");
  assert.deepEqual(position.outcomes, [100, 0]);
  assert.deepEqual(reviewCards(puzzle, null, position, candidates), [{ label: "Rxa7#", quality: "Best" }]);

  const continued = reviewLine([puzzle, mate], results);
  assert.equal(continued.pending.size, 0);
  assert.equal(continued.positions[1].quality, "Best");
  const finished = reviewLine([mate], results);
  assert.equal(finished.pending.size, 0);
  assert.equal(finished.positions[0].score, "1–0");
});

test("evaluation plots stored book scores and waits for a live baseline to grade the deviation", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "e7e5");
  const line = [start, white, black];
  const results = new WeakMap();
  const book = openingBook(white, black, play(black, "g1f3"));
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

test("a transposition resumes Book grades without changing the intervening engine grade", () => {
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
  const grades = [undefined, "Book", "Book", "Good", "Book", "Book"];
  assert.deepEqual([...partial.pending], [continuation]);
  assert.deepEqual(partial.positions.map(p => p.quality), grades);
  results.set(reply, result(reply, 300));
  results.set(continuation, result(continuation, 300));
  const review = reviewLine(line, results, book);
  assert.equal(review.pending.size, 0);
  assert.deepEqual(review.positions.map(p => p.quality), grades);
  assert.deepEqual(review.positions.slice(3).map(p => p.score), ["0.00", "+0.12", "+0.12"]);

  const branch = [...line.slice(0, -1), play(reply, "e2e4")];
  const changed = reviewLine(branch, results, book);
  assert.deepEqual([...changed.pending], [branch.at(-1)]);
  assert.equal(changed.positions[4].quality, "Book");
  assert.equal(changed.positions[4].score, "+3.00");
});

test("evaluation schedules each position once and publishes grades as out-of-order results arrive", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const line = [start, white, black];
  const results = new WeakMap();
  const empty = { positions: line.map(() => ({ quality: undefined })), pending: new Set(line) };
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
  assert.deepEqual(replyCards(before, results.get(before), openingBook(mate)), [{ label: "Qh4#", quality: "Best" }]);
  assert.equal(review.pending.size, 0);
  assert.equal(review.positions[0].score, "−M1");
  assert.deepEqual(review.positions[1], { score: "0–1", outcomes: [0, 100], advantage: -100, quality: "Best" });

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

test("the selected move gets its ranking before replies start, even with spare workers", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const line = [start, white, black];
  const pending = new Set(line);
  assert.deepEqual(reviewSearches(line, 2, pending, [], 1), [white]);
  const running = reviewSearches(line, 2, pending, [], 8);
  assert.deepEqual(running, [white, start]);
  pending.delete(white);
  assert.deepEqual(reviewSearches(line, 2, pending, running, 8), [start, black]);
  pending.delete(start);
  const next = play(black, "g1f3");
  pending.add(next);
  assert.deepEqual(reviewSearches([...line, next], 3, pending, [black], 8), [black]);
  assert.deepEqual(reviewSearches([start], 0, new Set([start]), [], 1), [start]);
});

test("navigation preserves active searches and a branch gives the free slot to the new move", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const next = play(black, "g1f3");
  const line = [start, white, black, next];
  const pending = new Set(line);
  const running = reviewSearches(line, 3, pending, [], 2);
  assert.deepEqual(running, [black, start]);
  assert.deepEqual(reviewSearches(line, 1, pending, running, 2), running);
  const branch = [start, white, play(white, "e7e5")];
  const jobs = reviewSearches(branch, 2, new Set(branch), running, 2);
  assert.deepEqual(jobs, [start, white]);
  assert.deepEqual(reviewSearches(branch, 2, new Set([start, branch[2]]), jobs, 2), [start, branch[2]]);
});

test("comparing lines shares workers and isolates failures until retry", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const main = play(white, "e7e5");
  const branch = play(white, "c7c5");
  const visible = new Set([white, branch]);
  const background = new Set([white, main]);
  const failed = new WeakSet();
  const queue = reviewQueue(visible, background, failed);
  assert.deepEqual([...queue.pending], [white, branch, main]);
  assert.deepEqual(reviewSearches([start, white, branch], 2, queue.pending, [main], 2), [main, white]);

  failed.add(branch);
  assert.deepEqual(reviewQueue(visible, background, failed), { pending: background, hasError: true });
  assert.deepEqual(reviewQueue(background, visible, failed), { pending: background, hasError: false });
  failed.add(main);
  assert.deepEqual(reviewQueue(visible, background, failed), { pending: new Set(), hasError: true });
  failed.delete(branch);
  assert.deepEqual(reviewQueue(visible, background, failed), { pending: visible, hasError: false });
  failed.add(white);
  assert.deepEqual(reviewQueue(visible, background, failed), { pending: new Set(), hasError: true });
});

test("a repeated board keeps its own ranking and history", () => {
  const line = [createGame()];
  for (const move of ["g1f3", "g8f6", "f3g1", "f6g8"]) line.push(play(line.at(-1), move));
  const start = line[0];
  const repeated = line.at(-1);
  assert.equal(repeated.key, start.key);
  const results = new WeakMap([[start, [candidate(start, "g1f3", 20)]]]);
  assert.ok(reviewLine(line, results).pending.has(repeated));
  results.set(repeated, [candidate(repeated, "d2d4", 0)]);
  const review = reviewLine(line, results);
  assert.equal(review.positions[0].score, "+0.20");
  assert.equal(review.positions.at(-1).score, "0.00");
  assert.deepEqual(replyCards(repeated, results.get(repeated)), [{ label: "d4", quality: "Best" }]);
});

test("playing a ranked reply fills the primary cards before the new position is searched", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const black = play(white, "c7c5");
  const replies = [candidate(white, "e7e5", -10), candidate(white, "e7e6", 0), candidate(white, "c7c5", 10)];
  const results = new WeakMap([[start, [candidate(start, "e2e4", 20)]], [white, replies]]);
  const line = [start, white, black];
  const { positions, pending } = reviewLine(line, results);
  assert.deepEqual([...pending], [black]);
  assert.equal(positions[2].score, "+0.10");
  assert.deepEqual(reviewCards(white, black.lastMove, positions[2], replies), [
    { label: "c5", quality: "Good" }, { label: "e5", quality: "Best" }, { label: "e6", quality: "Good" },
  ]);
  assert.deepEqual(reviewSearches(line, 2, pending, [], 8), [black]);
  const unranked = play(white, "a7a5");
  const branch = reviewLine([start, white, unranked], results);
  assert.equal(branch.positions[2].quality, undefined);
  assert.deepEqual(reviewCards(white, unranked.lastMove, branch.positions[2], replies), [
    { label: "a5", quality: undefined }, { label: "e5", quality: "Best" }, { label: "e6", quality: "Good" },
  ]);
  assert.deepEqual([...branch.pending], [unranked]);
  results.set(unranked, [candidate(unranked, "d2d4", 350)]);
  assert.equal(reviewLine([start, white, unranked], results).positions[2].quality, "Blunder");
});

test("cached mate scores count the remaining moves and preserve the special grade", () => {
  const start = createGame("5r1k/6pp/7N/r7/2Q5/8/8/4K3 w - - 0 1");
  const sacrifice = play(start, "c4g8");
  const forced = play(sacrifice, "f8g8");
  const line = [start, sacrifice, forced];
  const moves = [{ ...candidate(start, "c4g8", 2), mate: true }, candidate(start, "c4d4", 21)];
  const results = new WeakMap([[start, moves]]);
  const { positions, pending } = reviewLine(line, results);
  assert.equal(positions[1].quality, "Brilliant");
  assert.equal(positions[1].score, "+M1");
  assert.deepEqual(reviewSearches(line, 0, pending, [], 8), [sacrifice]);
  results.set(sacrifice, [{ ...candidate(sacrifice, "f8g8", 1), mate: true }]);
  assert.equal(reviewLine(line, results).positions[2].score, "+M1");
});

test("replies use the selected board and keep up to three strong moves for either side", () => {
  const white = play(createGame(), "e2e4");
  const black = play(white, "c7c5");
  const replies = [candidate(white, "e7e5", -10), candidate(white, "c7c5", 0), candidate(white, "e7e6", 10)];
  assert.deepEqual(replyCards(white, replies), [
    { label: "e5", quality: "Best" },
    { label: "c5", quality: "Good" },
    { label: "e6", quality: "Good" },
  ]);
  assert.deepEqual(replyCards(black, [candidate(black, "g1f3", 15), candidate(black, "f2f3", -250)]),
    [{ label: "Nf3", quality: "Great" }]);
  assert.deepEqual(replyCards(black, []), []);
  const mate = play(createGame(), "f2f3", "e7e5", "g2g4", "d8h4");
  assert.deepEqual(replyCards(mate, []), []);
});

test("1.g4 d5 keeps the suggested Book grade even when the engine ranks d5 first", () => {
  const start = createGame();
  const after = play(start, "g2g4");
  const reply = play(after, "d7d5");
  const line = [start, after, reply];
  const results = new WeakMap();
  const review = () => reviewLine(line, results, openings);
  assert.deepEqual(review().positions.map(p => p.quality), [undefined, undefined, "Book"]);
  const candidates = [candidate(start, "g1f3", 20)];
  const replies = [candidate(after, "d7d5", -120), candidate(after, "e7e5", -115)];
  results.set(start, candidates);
  results.set(after, replies);
  const position = review().positions[1];
  assert.deepEqual(reviewCards(start, after.lastMove, position, candidates, openings), [
    { label: "g4", quality: "Mistake" },
    { label: "e4", quality: "Book" },
    { label: "d4", quality: "Book" },
  ]);
  const suggested = replyCards(after, replies, openings);
  assert.deepEqual(suggested, [{ label: "d5", quality: "Book" }]);
  assert.deepEqual([...review().pending], [reply]);
  results.set(reply, result(reply, 300));
  assert.deepEqual(reviewCards(after, reply.lastMove, review().positions[2], replies, openings), suggested);
  assert.equal(review().positions[2].score, "−1.20");
  assert.deepEqual(reviewCards(start, after.lastMove, position, candidates, openingBook())[1],
    { label: "Nf3", quality: "Best" });
});

test("approved replies throughout the opening database retain their label when played", () => {
  for (const [key, position] of openings.positions) {
    if (!position.moves.some(row => row.book)) continue;
    const before = createGame(key + " 0 1");
    const replies = replyCards(before, [], openings);
    assert.ok(replies.length, key);
    const approved = new Set();
    for (const row of position.moves) {
      if (!row.book) continue;
      const game = play(before, row.uci);
      const review = reviewLine([before, game], new WeakMap(), openings);
      assert.equal(review.positions[1].quality, "Book", key + " " + row.uci);
      approved.add(lastMoveText(game));
    }
    for (const reply of replies) {
      assert.equal(reply.quality, "Book");
      assert.ok(approved.has(reply.label), key + " " + reply.label);
    }
  }
});

test("a book endpoint searches once for replies and keeps its stored evaluation until play continues", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const book = openingBook(white);
  const results = new WeakMap();
  const line = [start, white];
  assert.deepEqual([...reviewLine(line, results, book).pending], [white]);
  const replies = [candidate(white, "e7e5", -25)];
  results.set(white, replies);
  const review = reviewLine(line, results, book);
  assert.equal(review.pending.size, 0);
  assert.equal(review.positions[1].score, "+0.12");
  assert.deepEqual(replyCards(white, replies, book), [{ label: "e5", quality: "Best" }]);
  const black = play(white, "e7e5");
  const continued = reviewLine([...line, black], results, book);
  assert.deepEqual([...continued.pending], [black]);
  assert.equal(continued.positions[1].score, "−0.25");
});

test("12...Qxf5 has one grade in the reply, correction, played card and history", () => {
  const line = readPgn(`1.Nf3 Nc6 2.g3 Nf6 3.Bg2 e5 4.d3 Bc5 5.O-O O-O 6.Nbd2 b6
    7.c3 Bb7 8.b4 Bd6 9.Nh4 Qc8 10.Nc4 Be7 11.Nf5 d5 12.Nxe5 Qxf5 13.d4 Nxe5 *`);
  const before = line[23];
  const after = line[24];
  const moves = [candidate(before, "c8f5", -350), candidate(before, "c6e5", 0)];
  const expected = { label: "Qxf5", quality: "Great" };
  assert.deepEqual(replyCards(before, moves, openings), [expected]);
  assert.deepEqual(reviewCards(before, null, {}, moves, openings), [expected]);

  for (const repliesFirst of [true, false]) {
    const results = new WeakMap();
    const review = () => reviewLine(line, results, openings).positions[24];
    if (repliesFirst) {
      results.set(after, result(after, 100));
      assert.equal(review().quality, undefined);
    }
    results.set(before, moves);
    assert.equal(review().quality, "Great");
    assert.equal(review().score, "−3.50");
    results.set(after, result(after, -50));
    assert.equal(review().score, "−3.50");
    assert.equal(review().quality, "Great");
    assert.deepEqual(reviewCards(before, after.lastMove, review(), moves, openings)[0], expected);

    const other = play(before, "c6e5");
    const branch = reviewLine([...line.slice(0, 24), other], results, openings);
    assert.deepEqual(reviewCards(before, other.lastMove, branch.positions[24], moves, openings)[1], expected);
    assert.equal(review().quality, "Great");
  }
});

test("5.Ng5 loses ground and best reply 5...O-O preserves the advantage through the next search", () => {
  const line = readPgn("1.e4 d6 2.Nf3 Nf6 3.Nc3 g6 4.Bc4 Bg7 5.Ng5 O-O 6.h4 *");
  const [before, knight, castle, pawn] = line.slice(8);
  const replies = [candidate(knight, "e8g8", -50), candidate(knight, "e7e6", -40)];
  assert.deepEqual(replyCards(knight, replies, openings)[0], { label: "O-O", quality: "Best" });

  for (const ranked of [false, true]) {
    const choices = [candidate(before, "d2d4", 50)];
    if (ranked) choices.push(candidate(before, "f3g5", -60));
    const results = new WeakMap([[before, choices], [knight, replies]]);
    const review = () => reviewLine(line, results, openings).positions.slice(8);
    const [start, mistake, best] = review();
    assert.equal(mistake.quality, "Mistake");
    assert.ok(mistake.advantage < start.advantage);
    assert.deepEqual(best, { ...mistake, quality: "Best" });

    results.set(castle, [candidate(castle, "d2d4", 0)]);
    results.set(pawn, result(pawn, -120));
    assert.deepEqual(review().slice(1), [mistake, best, {
      score: "−1.20", quality: "Mistake", outcomes: [9, 36], advantage: -27,
    }]);
  }
});

test("every suggested rank keeps its grade and score when the next search disagrees", () => {
  const start = createGame();
  for (const before of [start, play(start, "e2e4")]) {
    const white = before.position.turn === "white";
    const choices = white ? ["e2e4", "d2d4", "g1f3"] : ["e7e5", "c7c5", "g8f6"];
    const moves = choices.map((move, i) => candidate(before, move, i * (white ? -10 : 10)));
    const scores = white ? ["0.00", "−0.10", "−0.20"] : ["0.00", "+0.10", "+0.20"];
    const replies = replyCards(before, moves);
    assert.deepEqual(replies.map(card => card.quality), ["Best", "Good", "Good"]);
    for (const [i, move] of choices.entries()) {
      const after = play(before, move);
      const results = new WeakMap([[before, moves]]);
      const cards = () => {
        const position = reviewLine([before, after], results).positions[1];
        assert.equal(position.quality, replies[i].quality);
        assert.equal(position.score, scores[i]);
        return reviewCards(before, after.lastMove, position, moves);
      };
      const expected = [replies[i], ...replies.filter((_, rank) => rank !== i)];
      assert.deepEqual(cards(), expected);
      results.set(after, result(after, white ? -500 : 500));
      assert.deepEqual(cards(), expected);
    }
  }
});

test("claiming a draw changes the outcome without regrading the ranked or book move", () => {
  const before = createGame("4k3/8/8/8/8/8/8/R3K3 w - - 99 51");
  const after = play(before, "a1a7");
  const claim = claimDraw(after);
  const moves = [candidate(before, "a1a7", 0), candidate(before, "a1a5", -200)];
  const results = new WeakMap([[before, moves]]);
  for (const book of [undefined, openingBook(after)]) {
    const [suggestion] = replyCards(before, moves, book);
    const position = reviewLine([before, claim], results, book).positions[1];
    assert.equal(position.quality, book ? "Book" : "Great");
    assert.deepEqual(position.outcomes, [0, 0]);
    assert.equal(position.score, "½–½");
    assert.deepEqual(reviewCards(before, claim.lastMove, position, moves, book)[0], suggestion);
  }
});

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
    results.set(after, result(after, white ? -150 : 150));
    assert.equal(grade(worse), "Great");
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
  assert.deepEqual(played, { label: "Qg8+", quality: "Brilliant" });
  assert.deepEqual(replyCards(before, [best, second]), [played]);
  assert.deepEqual(reviewCards(before, second.move, { quality: "Blunder" }, [best, second])[1], played);
  second.score = 500;
  assert.equal(position().quality, "Best");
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

test("suggestions use the mover's perspective and exclude weak alternatives", () => {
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

test("a mating first choice still allows a higher-ranked non-mating reply beside a worse move", () => {
  const before = play(createGame(), "f2f3", "e7e5", "g2g4");
  const mate = play(before, "d8h4");
  const best = { move: mate.lastMove, score: -1, mate: true };
  const moves = [best, candidate(before, "b8c6", -900), candidate(before, "a7a6", 0)];
  const played = moves[2].move;
  assert.deepEqual(reviewCards(before, played, { quality: "Blunder" }, moves).map(card => card.label),
    ["a6", "Qh4#", "Nc6"]);
  assert.deepEqual(reviewCards(before, null, { quality: undefined }, moves).map(card => card.label), ["Qh4#"]);
  assert.deepEqual(reviewCards(before, mate.lastMove, { quality: "Best" }, moves), [
    { label: "Qh4#", quality: "Best" },
  ]);
});

test("opening cards keep close and tied choices, using frequency order only at the start", () => {
  const start = createGame();
  const white = play(start, "e2e4");
  const book = openingBook(white);
  const choices = () => reviewCards(start, white.lastMove, { quality: "Book" }, [], book);
  assert.deepEqual(choices(), [{ label: "e4", quality: "Book" }]);
  const rows = book.positions.get(start.key).moves;
  rows.push({ uci: "a2a3", book: null }, { uci: "d2d4", book: bookScores });
  rows.push({ uci: "h2h3", book: { before: 25, after: -150 } });
  assert.deepEqual(choices().map(card => card.label), ["e4", "d4"]);
  assert.deepEqual(replyCards(start, [], book), choices());
  rows.push({ uci: "g1f3", book: { before: 25, after: 17 } }, { uci: "c2c4", book: { before: 25, after: 22 } });
  assert.deepEqual(choices().map(option => option.label), ["e4", "c4", "Nf3"]);
  assert.deepEqual(reviewCards(start, null, { quality: undefined }, [], book).map(card => card.label), ["e4", "d4", "h3"]);
});

test("6.Nbd2 keeps its grade card when the book ends at 5...Be7", () => {
  const line = [createGame()];
  for (const move of ["g1f3", "g8f6", "g2g3", "d7d5", "f1g2", "c7c5", "d2d3", "e7e6", "e1g1", "f8e7"]) {
    line.push(play(line.at(-1), move));
  }
  const shortBook = openingBook(...line.slice(1));
  const game = play(line.at(-1), "b1d2");
  line.push(game);
  assert.equal(reviewLine(line, new WeakMap(), openings).positions.at(-1).quality, "Book");
  const review = reviewLine(line, new WeakMap(), shortBook);
  assert.ok(review.positions.slice(1, 11).every(position => position.quality === "Book"));
  assert.deepEqual([...review.pending], [game.previous, game]);
  const alternatives = [candidate(game.previous, "b1c3", 0)];
  const suggestions = score => {
    const results = new WeakMap([[game.previous, alternatives], [game, result(game, score)]]);
    const position = reviewLine(line, results, shortBook).positions.at(-1);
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
        assert.equal(cards[0].label, lastMoveText(game));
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
        { label: lastMoveText(game), quality: grade },
      ]);
    }
  }
});

test("the played card stays first and shows only the move and grade even outside the top three", () => {
  const start = createGame();
  const moves = [candidate(start, "e2e4", 40), candidate(start, "d2d4", 35), candidate(start, "c2c4", 30)];
  const labels = (move, position) => reviewCards(start, play(start, move).lastMove, position, moves).map(card => card.label);
  assert.deepEqual(labels("d2d4", { quality: undefined }), ["d4", "e4", "c4"]);
  for (const quality of ["Best", "Great", "Brilliant"]) {
    assert.deepEqual(labels("e2e4", { quality }), ["e4", "d4", "c4"]);
  }
  assert.deepEqual(labels("d2d4", { quality: "Good" }), ["d4", "e4", "c4"]);
  const bad = { quality: "Blunder", score: "−4.00", advantage: -80 };
  assert.deepEqual(labels("f2f3", bad), ["f3", "e4", "d4"]);
  const good = { quality: "Good", score: "+0.24", advantage: 5 };
  assert.deepEqual(reviewCards(start, play(start, "d2d4").lastMove, good, moves)[0], { label: "d4", quality: "Good" });
  assert.deepEqual(reviewCards(start, null, { quality: undefined }, moves).map(c => c.label), ["e4", "d4", "c4"]);
});

test("Black gets the two highest-scoring book replies from Black's perspective", () => {
  const before = play(createGame(), "e2e4");
  const after = play(before, "e7e5");
  const book = openingBook(after);
  const rows = book.positions.get(before.key).moves;
  rows.push({ uci: "e7e6", book: { before: 25, after: 10 } },
    { uci: "c7c5", book: { before: 25, after: -5 } }, { uci: "c7c6", book: { before: 25, after: 0 } });
  const cards = reviewCards(before, after.lastMove, { quality: "Book" }, [], book);
  assert.deepEqual(cards.map(card => card.label), ["e5", "c5", "c6"]);
  assert.deepEqual(replyCards(before, [], book).map(card => card.label), ["c5", "c6", "e6"]);
  assert.ok(cards.every(card => card.quality === "Book" && !("score" in card)));
});

test("44...Kh5 keeps Kf6 visible as Best when the next search improves Black's score", () => {
  const before = createGame("8/6R1/7p/5pk1/6r1/5KP1/5P2/8 b - - 1 44");
  const after = play(before, "g5h5");
  const moves = [candidate(before, "g5f6", 340), candidate(before, "g5h5", 355)];
  const results = new WeakMap([[before, moves], [after, result(after, 295)]]);
  const position = reviewLine([before, after], results).positions[1];
  assert.deepEqual(reviewCards(before, after.lastMove, position, moves), [
    { label: "Kh5", quality: "Good" },
    { label: "Kf6", quality: "Best" },
  ]);
});

test("only Good or better alternatives survive score changes for both colors", () => {
  const start = createGame();
  for (const before of [start, play(start, "e2e4")]) {
    const white = before.position.turn === "white";
    const sign = white ? 1 : -1;
    const [best, second, played] = white ? ["e2e4", "d2d4", "g1f3"] : ["e7e5", "c7c5", "g8f6"];
    const after = play(before, played);
    const moves = [candidate(before, best, 0), candidate(before, second, -10 * sign), candidate(before, played, -400 * sign)];
    for (const score of [-400, 100]) {
      const results = new WeakMap([[before, moves], [after, result(after, sign * score)]]);
      const position = reviewLine([before, after], results).positions[1];
      const labels = white ? ["Nf3", "e4", "d4"] : ["Nf6", "e5", "c5"];
      const cards = reviewCards(before, after.lastMove, position, moves);
      assert.deepEqual(cards.map(card => card.label), labels);
      assert.deepEqual(cards.map(card => card.quality), ["Blunder", "Best", "Good"]);
      for (const loss of [60, 120, 300]) {
        const choices = [moves[0], candidate(before, second, -loss * sign), moves[2]];
        const filtered = reviewCards(before, after.lastMove, position, choices);
        assert.deepEqual(filtered.map(card => card.label), labels.slice(0, 2));
      }
    }
  }
});

test("47.Kf5 keeps Kh4 from the compact row while excluding a much weaker move", () => {
  const before = createGame("8/6k1/7p/8/6K1/6P1/5P2/8 w - - 1 47");
  const moves = [candidate(before, "g4f5", 540), candidate(before, "g4h4", 480), candidate(before, "g4f3", 100)];
  const expected = [{ label: "Kf5", quality: "Best" }, { label: "Kh4", quality: "Good" }];
  assert.deepEqual(replyCards(before, moves), expected);
  const after = play(before, "g4f5");
  const results = new WeakMap([[before, moves]]);
  const cards = () => reviewCards(before, after.lastMove, reviewLine([before, after], results).positions[1], moves);
  assert.deepEqual(cards(), expected);
  results.set(after, [candidate(after, "g7f7", 600)]);
  assert.deepEqual(cards(), expected);
  const other = play(before, "g4h4");
  const position = reviewLine([before, other], results).positions[1];
  assert.deepEqual(reviewCards(before, other.lastMove, position, moves), [expected[1], expected[0]]);
});

test("a forced win found later keeps the close alternatives from the original ranking", () => {
  const before = createGame();
  const after = play(before, "e2e4");
  const moves = [candidate(before, "e2e4", 900), candidate(before, "d2d4", 890)];
  const results = new WeakMap([[before, moves], [after, [{ move: after.moves[0], mate: true, score: 3 }]]]);
  const position = reviewLine([before, after], results).positions[1];
  assert.equal(position.score, "+M3");
  assert.deepEqual(reviewCards(before, after.lastMove, position, moves), [
    { label: "e4", quality: "Best" }, { label: "d4", quality: "Good" },
  ]);
});
