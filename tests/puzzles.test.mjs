import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { readQuery, searchPuzzles } from "../server/puzzles.ts";
import { starterPuzzles } from "../src/ui/starter-puzzles.ts";
import { play, uci } from "./fixtures.mjs";
import { puzzleLine, solutionStep } from "../src/ui/puzzle.ts";
import { defaults } from "../src/puzzles.ts";

function database(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE puzzles(id TEXT, rating INTEGER, fen TEXT, moves TEXT);
    CREATE VIRTUAL TABLE search USING fts5(tags, content='', detail=none, columnsize=0);
  `);
  const puzzle = db.prepare("INSERT INTO puzzles VALUES (?, ?, 'fen', 'moves')");
  const search = db.prepare("INSERT INTO search(rowid, tags) VALUES (?, ?)");
  function add(id, rating, tags) {
    const row = puzzle.run(id, rating);
    search.run(row.lastInsertRowid, tags + " r" + Math.floor(rating / 100));
  }
  function find(params) {
    return searchPuzzles(db, readQuery(new URLSearchParams(params)));
  }
  return { add, find };
}

test("filters combine alternatives in each group and enforce exact bounds", t => {
  const { add, find } = database(t);
  add("a", 1150, "popular white endgame fork");
  add("b", 1205, "popular white endgame pin");
  add("c", 1149, "popular white endgame fork");
  add("d", 1206, "popular white endgame fork");
  add("e", 1180, "popular black endgame fork");
  add("f", 1180, "popular white middlegame pin");
  add("g", 1180, "white endgame pin");
  const params = "min=1150&max=1205&tag=white&tag=endgame&tag=fork&tag=pin";
  const ids = query => find(query).puzzles.map(p => p.id).sort();
  assert.deepEqual(ids(params), ["a", "b"]);
  assert.deepEqual(ids(params + "&popular=false"), ["a", "b", "g"]);
  assert.deepEqual(ids("min=1205&max=1205"), ["b"]);
  assert.deepEqual(find("tag=opening"), { puzzles: [], cursor: null });
});

test("personal opening combines with solver color and game phase", t => {
  const { add, find } = database(t);
  add("a", 1150, "popular white personalOpening middlegame");
  add("b", 1150, "popular black personalOpening opening");
  add("c", 1150, "popular white opening");
  const ids = query => find("tag=personalOpening" + query).puzzles.map(p => p.id).sort();
  assert.deepEqual(ids(""), ["a", "b"]);
  assert.deepEqual(ids("&tag=white"), ["a"]);
  assert.deepEqual(ids("&tag=opening"), ["b"]);
  assert.deepEqual(ids("&tag=white&tag=opening"), []);
});

test("pages wrap once and stop after the final partial batch", t => {
  const { add, find } = database(t);
  for (let i = 1; i <= 237; i++) add(String(i), 1000, "popular");
  const first = find("cursor=210.210");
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

test("invalid queries are rejected before reaching SQLite", () => {
  for (const params of ["min=1200&max=900", "min=x", "max=9999", "tag=fork OR pin", "popular=1", "cursor=x"]) {
    assert.equal(readQuery(new URLSearchParams(params)), null);
  }
});

test("starter puzzles fit the default range and have playable solutions", () => {
  assert.deepEqual([defaults.min, defaults.max], [500, 1500]);
  for (const puzzle of starterPuzzles) {
    assert.ok(puzzle.rating >= defaults.min && puzzle.rating <= defaults.max);
    assert.ok(puzzleLine(puzzle).length >= 2);
  }
  assert.ok(readQuery(new URLSearchParams("min=300&max=3400")));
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
