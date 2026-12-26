import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { createRoot } from "solid-js";
import { createPuzzleSet } from "../src/ui/puzzles/puzzle-set.ts";
import { readQuery, searchMixedPuzzles, searchPuzzles } from "../server/puzzles.ts";
import { starterPuzzles } from "../src/ui/puzzles/starter-puzzles.ts";
import { uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";
import { fetchPuzzles } from "../src/ui/puzzles/puzzle.ts";
import { puzzleLine, solutionStep } from "../src/puzzle-line.ts";
import { batchSize, defaults } from "../src/puzzles.ts";

function database(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE puzzles(id TEXT, rating INTEGER, fen TEXT, moves TEXT, popularity INTEGER);
    CREATE VIRTUAL TABLE search USING fts5(tags, content='', detail=none, columnsize=0);
  `);
  const puzzle = db.prepare("INSERT INTO puzzles VALUES (?, ?, 'fen', 'moves', ?)");
  const search = db.prepare("INSERT INTO search(rowid, tags) VALUES (?, ?)");
  function add(id, rating, tags, popularity = 90) {
    const row = puzzle.run(id, rating, popularity);
    search.run(row.lastInsertRowid, tags + " r" + Math.floor(rating / 100));
  }
  function find(params) {
    return searchPuzzles(db, readQuery(new URLSearchParams(params)));
  }
  return { add, find, db };
}

test("filters combine alternatives in each group and enforce exact bounds", t => {
  const { add, find } = database(t);
  add("a", 1150, "white endgame fork");
  add("b", 1205, "white endgame pin");
  add("c", 1149, "white endgame fork");
  add("d", 1206, "white endgame fork");
  add("e", 1180, "black endgame fork");
  add("f", 1180, "white middlegame pin");
  add("g", 1180, "white endgame pin");
  const params = "min=1150&max=1205&tag=white&tag=endgame&tag=fork&tag=pin";
  const ids = query => find(query).puzzles.map(p => p.id).sort();
  assert.deepEqual(ids(params), ["a", "b", "g"]);
  assert.deepEqual(ids("min=1205&max=1205"), ["b"]);
  assert.deepEqual(find("tag=opening"), { puzzles: [], cursor: null });
});

test("personal opening combines with solver color and game phase", t => {
  const { add, find } = database(t);
  add("a", 1150, "white personalOpening middlegame");
  add("b", 1150, "black personalOpening opening");
  add("c", 1150, "white opening");
  const ids = query => find("tag=personalOpening" + query).puzzles.map(p => p.id).sort();
  assert.deepEqual(ids(""), ["a", "b"]);
  assert.deepEqual(ids("&tag=white"), ["a"]);
  assert.deepEqual(ids("&tag=opening"), ["b"]);
  assert.deepEqual(ids("&tag=white&tag=opening"), []);
});

test("a wide rating range without tags still filters both sides of the wrap", t => {
  const { add, find } = database(t);
  add("a", 900, "fork");
  add("b", 899, "");
  add("c", 2100, "", 100);
  add("d", 2101, "fork");
  const page = find("min=900&max=2100&cursor=3.3.1.0");
  assert.deepEqual(page.puzzles.map(puzzle => puzzle.id), ["c", "a"]);
  assert.equal(page.cursor, null);
});

test("pages wrap once and stop after the final partial batch", t => {
  const { add, find } = database(t);
  for (let i = 1; i <= 237; i++) add(String(i), 1000, "", 100);
  const first = find("cursor=210.210.2.0");
  const second = find("cursor=" + first.cursor);
  const third = find("cursor=" + second.cursor);
  const pages = [first, second, third];
  assert.deepEqual(pages.map(page => page.puzzles.length), [100, 100, 37]);
  const ids = pages.flatMap(page => page.puzzles.map(p => p.id));
  assert.equal(ids[0], "210");
  assert.equal(ids.at(-1), "209");
  assert.equal(new Set(ids).size, 237);
  assert.equal(third.cursor, null);
});

test("draws scale smoothly with popularity and reach every puzzle once", t => {
  const { add, find } = database(t);
  const scores = [-100, -50, 0, 80, 90, 100];
  for (let i = 0; i < 600; i++) add(String(i), 1000, "fork", scores[i % scores.length]);
  const counts = scores.map(() => 0);
  for (let seed = 0; seed < 100; seed++) {
    const ids = [];
    let cursor = "551.551." + seed * 7919 + ".0";
    while (cursor) {
      const page = find("tag=fork&cursor=" + cursor);
      if (!ids.length) {
        for (const puzzle of page.puzzles) counts[Number(puzzle.id) % scores.length]++;
      }
      ids.push(...page.puzzles.map(p => p.id));
      cursor = page.cursor;
      if (cursor) assert.equal(page.puzzles.length, batchSize);
      assert.ok(ids.length <= 600);
    }
    assert.equal(new Set(ids).size, 600);
  }
  const neutral = counts[scores.indexOf(0)];
  for (const [i, expected] of [0.1, 0.325, 1, 1.28, 1.54, 2].entries()) {
    assert.ok(counts[i] > 0);
    assert.ok(Math.abs(counts[i] / neutral - expected) < (expected < 1 ? 0.04 : 0.1), counts.join(", "));
  }
});

test("invalid queries are rejected before reaching SQLite", () => {
  for (const params of ["min=1200&max=900", "min=x", "max=9999", "tag=fork OR pin", "cursor=x", "cursor=1.2.1000000000.0", "cursor=1.2.0.2"]) {
    assert.equal(readQuery(new URLSearchParams(params)), null);
  }
});

test("downloads validate ratings and reject malformed or stalled pages", async t => {
  const signal = new AbortController().signal;
  let page = { puzzles: starterPuzzles, cursor: null };
  t.mock.method(globalThis, "fetch", async () => Response.json(page));
  assert.deepEqual(await fetchPuzzles(defaults, null, signal), page);
  page = { puzzles: [{ ...starterPuzzles[0], rating: defaults.max + 1 }], cursor: null };
  await assert.rejects(fetchPuzzles(defaults, null, signal), /batch/);
  page = { puzzles: [], cursor: "1.2.0.0" };
  await assert.rejects(fetchPuzzles(defaults, null, signal), /cursor/);
  page = { puzzles: Array(batchSize).fill(starterPuzzles[0]), cursor: "1.2.0.0" };
  await assert.rejects(fetchPuzzles(defaults, "1.2.0.0", signal), /cursor/);
  page.cursor = "invalid";
  await assert.rejects(fetchPuzzles(defaults, null, signal), /cursor/);
});

test("starter puzzles fit the default range and have playable solutions", () => {
  assert.deepEqual([defaults.min, defaults.max], [500, 1500]);
  for (const puzzle of starterPuzzles) {
    assert.ok(puzzle.rating >= defaults.min && puzzle.rating <= defaults.max);
    assert.ok(puzzleLine(puzzle).length >= 2);
  }
  assert.ok(readQuery(new URLSearchParams("min=300&max=3400")));
});

test("practice starts after the setup move and replays a legal solution", () => {
  const puzzle = {
    id: "0339N",
    fen: "4r1k1/p3Nppp/1n2p3/3q4/8/P1Q1PP2/6PP/2R3K1 b - - 5 26",
    moves: "e8e7 c3c8 b6c8 c1c8 d5d8 c8d8 e7e8 d8e8",
  };
  const line = puzzleLine(puzzle);
  assert.equal(line[0].position.turn, "white");
  assert.deepEqual(line.map(game => uci(game.lastMove)), puzzle.moves.split(" "));
  assert.throws(() => puzzleLine({ ...puzzle, moves: "e8e7" }), /Incomplete/);
  assert.throws(() => puzzleLine({ ...puzzle, moves: "a1a2" }), /Invalid move/);
});

test("any mate in one solves the puzzle, but a check alone does not", () => {
  const solution = puzzleLine({
    id: "EeYza",
    fen: "6k1/6pp/1p6/p7/P1PQ4/1P4rq/4p3/R3R1K1 w - - 1 35",
    moves: "g1f2 h3h2",
  });
  const [start] = solution;
  for (const move of ["h3h2", "h3g2", "g3g2"]) {
    assert.equal(solutionStep(solution, [start, play(start, move)], 1), 1, move);
  }
  assert.equal(solutionStep(solution, [start, play(start, "g3f3")], 1), -1);
});

test("an alternative mate finishes a longer puzzle only after the correct moves", () => {
  const solution = puzzleLine({
    id: "00KYU",
    fen: "3r4/p2n2kp/1p2Bpp1/2r2N2/4q3/6QP/P5P1/5R1K b - - 1 40",
    moves: "g7f8 g3d6 f8e8 d6e7",
  });
  const [start, check, reply] = solution;
  const played = [start, check, reply, play(reply, "f5g7")];
  assert.equal(solutionStep(solution, played, 3), 3);
  assert.equal(solutionStep(solution, played, 2), 2);

  const detour = play(start, "g3h4");
  const defense = play(detour, "d8e8");
  const mate = play(defense, "h4h6");
  assert.equal(mate.result, "Checkmate");
  assert.equal(solutionStep(solution, [start, detour, defense, mate], 3), -1);
});

test("puzzle progress follows the displayed moves through detours, review and continued play", () => {
  const solution = puzzleLine(starterPuzzles[2]);
  const start = solution[0];
  const detour = start.moves.find(move => uci(move) !== uci(solution[1].lastMove));
  const branch = [start, play(start, uci(detour))];
  assert.equal(solutionStep(solution, branch, 1), -1);
  assert.equal(solutionStep(solution, branch, 0), 0);

  const played = [start];
  for (const step of solution.slice(1)) {
    played.push(play(played.at(-1), uci(step.lastMove)));
  }
  const last = played.at(-1);
  played.push(play(last, uci(last.moves[0])));
  assert.equal(solutionStep(solution, played, 1), 1);
  assert.equal(solutionStep(solution, played, played.length - 1), solution.length - 1);
});

test("mixed practice includes only matching due reviews and never returns known puzzles as new", t => {
  const { db, add } = database(t);
  db.exec(`ATTACH ':memory:' AS saved;
    CREATE TABLE saved.reviews(puzzle TEXT PRIMARY KEY, due TEXT, streak INTEGER);
    INSERT INTO saved.reviews VALUES ('a','2000-01-01',1),('b','2000-01-01',0),('c','2999-01-01',1),
      ('d','2000-01-01',1),('e','2000-01-01',0),('f','2000-01-01',1),('gone','2000-01-01',1)`);
  for (const id of ["a", "b", "c", "new"]) add(id, 1200, "personalOpening fork");
  add("d", 1200, "fork");
  add("e", 1200, "personalOpening fork", -100);
  add("f", 1450, "personalOpening fork");
  const query = readQuery(new URLSearchParams("min=1200&max=1400&tag=personalOpening&tag=fork"));
  const page = searchMixedPuzzles(db, query);
  assert.deepEqual(page.puzzles.map(item => item.id).sort(), ["a", "b", "e", "new"]);
  assert.equal(page.cursor, null);
  db.exec("INSERT INTO saved.reviews VALUES ('new','2999-01-01',1)");
  assert.equal(searchMixedPuzzles(db, query).puzzles.length, 3);
});

test("full mixed batches cap reviews and page through unseen puzzles exactly once", t => {
  const { db, add } = database(t);
  db.exec("ATTACH ':memory:' AS saved; CREATE TABLE saved.reviews(puzzle TEXT PRIMARY KEY, due TEXT, streak INTEGER)");
  for (let i = 0; i < 350; i++) {
    add(String(i), 1200, "", i % 101);
    if (i < 200) db.prepare("INSERT INTO saved.reviews VALUES (?, '2000-01-01', ?)").run(String(i), i % 2);
  }
  const query = readQuery(new URLSearchParams());
  const first = searchMixedPuzzles(db, query);
  assert.equal(first.puzzles.length, 200);
  const reviews = first.puzzles.filter(item => Number(item.id) < 200);
  assert.equal(reviews.filter(item => Number(item.id) % 2).length, 60);
  assert.equal(reviews.length, 100);
  const second = searchMixedPuzzles(db, { ...query, cursor: first.cursor });
  assert.equal(second.cursor, null);
  assert.equal(second.puzzles.length, 50);
  assert.equal(new Set([...first.puzzles, ...second.puzzles].map(item => item.id)).size, 250);
});

test("practice retries the exhausted page and keeps the set through a profile change", async t => {
  let current;
  let changed = false;
  const set = createRoot(dispose => {
    t.after(dispose);
    return createPuzzleSet(() => current, (puzzle, index) => { current = { puzzle, index }; }, () => { changed = true; });
  });
  const first = { puzzles: Array(batchSize).fill(starterPuzzles[0]), cursor: "1.2.0.0" };
  const last = { puzzles: [starterPuzzles[1]], cursor: null };
  const responses = [Response.json(first), new Response(null, { status: 503 }), Response.json(last),
    new Response(null, { status: 412 })];
  t.mock.method(globalThis, "fetch", async () => responses.shift());
  t.mock.method(console, "error", () => {});
  const signal = new AbortController().signal;
  assert.equal(await set.apply(defaults, signal), "applied");
  for (let i = 1; i < batchSize; i++) set.next();
  await setImmediate();
  assert.equal(set.failed(), true);
  assert.equal(set.nextLabel(), "Load more");
  set.next();
  await setImmediate();
  assert.equal(set.remaining(), 1);
  set.next();
  assert.equal(current.puzzle.id, starterPuzzles[1].id);
  await set.apply({ ...defaults, reviews: true }, signal);
  assert.equal(changed, true);
  assert.deepEqual(set.filters(), defaults);
  assert.equal(set.index(), batchSize);
});
