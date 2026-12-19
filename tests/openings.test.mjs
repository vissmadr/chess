import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { readBroadcast } from "../scripts/broadcasts.mjs";
import { gameCount, isBookMove, openingHistory, openingName, readOpeningBook } from "../src/openings/index.ts";
import { applyMove, createGame, toFen, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

const load = name => JSON.parse(readFileSync("public/openings/" + name + ".json", "utf8"));
const book = readOpeningBook(load("lines"), load("positions"));

test("Explore loads only distinct personal variations with indexed moves", () => {
  const families = [...new Set(book.lines.map(line => line.family))];
  assert.deepEqual(families, ["King's Indian Attack", "King's Indian Defense", "Pirc Defense"]);
  const labels = book.lines.map(line => line.family + " " + line.name);
  assert.equal(new Set(labels).size, labels.length);
  for (const line of book.lines) {
    const history = openingHistory(line);
    for (const game of history.slice(1)) {
      const entries = book.positions.get(game.previous.key)?.moves;
      assert.ok(entries?.some(move => move.uci === uci(game.lastMove)), game.key);
    }
    assert.ok(book.positions.has(history.at(-1).key));
  }
});

test("every continuation in the wider statistics is legal and ordered by frequency", () => {
  for (const [key, position] of book.positions) {
    const game = createGame(key + " 0 1");
    const legal = new Map(game.moves.map(move => [uci(move), move]));
    const total = position.moves.reduce((sum, move) => sum + gameCount(move), 0);
    let previous = total;
    for (const row of position.moves) {
      assert.ok(legal.has(row.uci), row.uci + " in " + key);
      const count = gameCount(row);
      assert.ok(count <= previous);
      previous = count;
      if (!row.book) continue;
      const next = applyMove(game, legal.get(row.uci));
      assert.ok(!next.result);
      if (position.white?.moves.includes(row) || position.black?.moves.includes(row)) continue;
      assert.ok(count >= total / 1000 && count >= (book.positions.has(next.key) ? 5 : 20));
    }
  }
});

test("broadcast identity uses the whole game and tolerates annotations and an explicit starting FEN", () => {
  const tags = `[Variant "Standard"]
[White "Player A"]
[Black "Player B"]
[Date "2025.01.01"]
[WhiteElo "2200"]
[BlackElo "2999"]
[Result "1-0"]`;
  const fen = toFen(createGame().position);
  const game = readBroadcast(tags + "\n\n1. e4 e5 2. Nf3 1-0");
  assert.deepEqual(game.opening, ["e4", "e5", "Nf3"]);
  assert.equal(game.result, 0);
  assert.ok(game.id);
  const annotated = `${tags}\n[FEN "${fen}"]\n\n1. e4! {clock} 1... e5 $1 2. Nf3 1-0`;
  assert.deepEqual(readBroadcast(annotated), game);
  const compact = tags.replaceAll("\n", "\r\n") + "\r\n\r\n1.e4{clock}e5 2.Nf3 1-0";
  assert.deepEqual(readBroadcast(compact), game);
  assert.equal(readBroadcast(annotated.replace('[Date "2025.01.01"]\n', "")).id, undefined);
  assert.ok(readBroadcast(annotated.replace("2025.01.01", "????.??.??")).id);
  assert.equal(readBroadcast(annotated.replace("2200", "2199")), undefined);
  assert.equal(readBroadcast(annotated.replace("2999", "3000")), undefined);
  assert.equal(readBroadcast(annotated.replace(fen, "other")), undefined);
  const long = tags + "\n\n" + "1. Nf3 Nf6 2. Ng1 Ng8 ".repeat(10);
  const first = readBroadcast(long + "21. e4 1-0");
  const second = readBroadcast(long + "21. d4 1-0");
  assert.equal(first.opening.length, 40);
  assert.deepEqual(first.opening, second.opening);
  assert.notEqual(first.id, second.id);
});

test("book moves follow the position across transpositions", () => {
  const start = createGame();
  const a = play(start, "d2d4", "g8f6", "c2c4", "g7g6");
  const b = play(start, "c2c4", "g8f6", "d2d4", "g7g6");
  assert.equal(a.key, b.key);
  for (const position of [a, b]) {
    const game = play(position, "b1c3", "f8g7", "e2e4", "d7d6");
    assert.ok(isBookMove(book, game));
    assert.match(openingName(book, game), /King's Indian Defense/);
  }
  const pirc = play(start, "e2e4", "d7d6", "d2d4", "g8f6", "b1c3", "g7g6");
  assert.match(openingName(book, pirc), /Pirc Defense/);
  assert.ok(isBookMove(book, pirc));
});

test("opening names do not excuse losing moves", () => {
  const game = play(createGame(), "e2e4", "e7e5", "e1e2");
  assert.match(openingName(book, game), /Bongcloud/);
  assert.equal(isBookMove(book, game), false);
  assert.equal(isBookMove(book, game.previous), true);
  assert.equal(isBookMove(book, play(createGame(), "f2f3")), false);
});

test("malformed lines and statistics fail at load", () => {
  assert.throws(() => readOpeningBook([], []), /lines/);
  assert.throws(() => readOpeningBook(book.lines, [["key", "", [["e2e4", 1, -1, 0, true]]]]), /move/);
  const entry = ["e2e4", 1, 2, 3, true];
  const read = moves => readOpeningBook(book.lines, [[createGame().key, "", moves]]);
  const choices = (moves, variations = [0]) => readOpeningBook(book.lines, [
    [createGame().key, "", [entry], moves, ["e2e4"], variations, [1]],
  ]);
  assert.throws(() => choices(["e2e4"], [book.lines.length]), /Unknown repertoire variation/);
  assert.throws(() => choices(["e2e4"], [0, 0]), /Invalid repertoire variations/);
  assert.throws(() => choices(["e2e4"], []), /Missing white repertoire variation/);
  assert.throws(() => choices(["e2e4"]), /do not match the repertoire index/);
  assert.throws(() => choices(["e2e4"], book.lines.map((_, i) => i)), /do not match the repertoire index/);
  assert.throws(() => choices(["d2d4"]), /Unknown repertoire/);
  assert.throws(() => choices(["e2e4", "e2e4"]), /Invalid repertoire/);
  assert.throws(() => choices([]), /Missing repertoire/);
  assert.throws(() => read([entry, entry]), /Duplicate/);
  assert.throws(() => read([["e2e4", 0, 0, 0, true]]), /No games/);
  assert.throws(() => read([["e2e2", 1, 2, 3, true]]), /move/);
  assert.throws(() => readOpeningBook(book.lines, [["key", "", [entry]]]), /initial/);
});
