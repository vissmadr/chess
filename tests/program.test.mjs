import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseProfile, profileStore } from "../server/profile.ts";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { endProgram, readProgram, startProgram } from "../server/program.ts";
import { isResult, openProgress, saveResult } from "../server/progress.ts";
import { readStats } from "../server/stats.ts";
import { defaultProgram, isProgramSetup, passes, programMix } from "../src/program.ts";
import { starterPuzzles } from "../src/ui/puzzles/starter-puzzles.ts";
import { puzzleAttempt } from "../src/ui/attempts.ts";
import { requestProgram } from "../src/ui/local-progress.ts";

const setup = { ...defaultProgram, size: 50 };

function databases(t) {
  const db = openProgress();
  const catalog = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    catalog.close();
  });
  catalog.exec(`
    CREATE TABLE puzzles(id TEXT UNIQUE, rating INTEGER, fen TEXT, moves TEXT);
    CREATE VIRTUAL TABLE search USING fts5(tags, content='', detail=none, columnsize=0);
  `);
  const puzzle = catalog.prepare("INSERT INTO puzzles VALUES (?, ?, ?, ?)");
  const search = catalog.prepare("INSERT INTO search(rowid, tags) VALUES (?, ?)");
  for (const [index, side] of ["white", "black"].entries()) {
    const { fen, moves } = starterPuzzles[index];
    for (const [prefix, theme] of [["O", "personalOpening"], ["R", "endgame rookEndgame"],
      ["P", "endgame pawnEndgame"], ["Q", "endgame queenEndgame"]]) {
      for (let i = 0; i < 32; i++) {
        const { lastInsertRowid } = puzzle.run(prefix + side + i, i === 31 ? 1501 : 1000, fen, moves);
        search.run(lastInsertRowid, `${side} ${theme} ${i < 10 ? "popular" : ""} r10`);
      }
    }
  }
  return { db, catalog };
}

function answer(program, changes = {}) {
  const { puzzle } = program.next;
  return {
    id: crypto.randomUUID(), kind: "puzzle", side: puzzle.id.includes("white") ? "white" : "black",
    rating: puzzle.rating, puzzleId: puzzle.id, program: { id: program.id, step: program.done },
    elapsedMs: 2000, solved: true, hinted: false, mistaken: false, ...changes,
  };
}

test("program settings scale a four-week set and reject unsupported choices", () => {
  assert.equal(isProgramSetup(defaultProgram), true);
  assert.equal(defaultProgram.size * passes / defaultProgram.daily, 28);
  assert.deepEqual(programMix(defaultProgram).map(row => row.count), [420, 140, 140]);
  for (const change of [{ size: 0 }, { size: 75 }, { size: 1100 }, { daily: 5 }, { opening: 120 },
    { min: 2200 }, { max: 3500 }, { popular: 0 }, { ending: "unknown" }]) {
    assert.equal(isProgramSetup({ ...setup, ...change }), false);
  }
});

test("sets enforce quotas, both colors, unique puzzles, exact ratings and availability", t => {
  const { db, catalog } = databases(t);
  assert.throws(() => startProgram(db, catalog, { ...setup, popular: true }), /10 of 15/);
  assert.equal(readProgram(db), null);
  startProgram(db, catalog, setup);
  assert.throws(() => startProgram(db, catalog, setup), /already running/);
  const rows = db.prepare("SELECT puzzle, rating FROM program_puzzles ORDER BY slot").all();
  assert.equal(new Set(rows.map(row => row.puzzle)).size, 50);
  assert.ok(rows.every(row => row.rating <= 1500));
  for (const side of ["white", "black"]) {
    for (const [tag, count] of [["O", 15], ["R", 5], ["P", 5]]) {
      assert.equal(rows.filter(row => row.puzzle.startsWith(tag + side)).length, count);
    }
  }
});

test("odd topic counts still balance the solver colors across the whole set", t => {
  const { db, catalog } = databases(t);
  startProgram(db, catalog, { ...setup, opening: 50 });
  const rows = db.prepare("SELECT puzzle FROM program_puzzles").all();
  assert.equal(rows.filter(row => row.puzzle.includes("white")).length, 25);
  assert.equal(rows.filter(row => row.puzzle.includes("black")).length, 25);
  for (const [prefix, count] of [["O", 25], ["R", 13], ["P", 12]]) {
    assert.equal(rows.filter(row => row.puzzle.startsWith(prefix)).length, count);
  }
});

test("mislabeled solver colors cannot fill a quota", t => {
  const { db, catalog } = databases(t);
  const black = starterPuzzles[1];
  catalog.prepare("UPDATE puzzles SET fen = ?, moves = ? WHERE id LIKE 'Owhite%'").run(black.fen, black.moves);
  t.mock.method(console, "warn", () => {});
  assert.throws(() => startProgram(db, catalog, setup), /White has 0 of 15/);
  assert.equal(readProgram(db), null);
});

test("the browser rejects inconsistent pass totals and unsavable positions", async t => {
  const { db, catalog } = databases(t);
  startProgram(db, catalog, setup);
  saveResult(db, answer(readProgram(db)));
  const program = readProgram(db);
  let response = program;
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  const { signal } = new AbortController();
  assert.equal((await requestProgram(signal)).done, 1);
  const puzzle = { ...program.next.puzzle, id: "invalid id" };
  for (const changes of [{ done: 0 }, { done: 1.5 }, { id: 0 }, { rounds: [] }, { next: null },
    { rounds: [{ attempts: 1, solved: 2, averageMs: 2000 }] }, { next: { ...program.next, puzzle } }]) {
    response = { ...program, ...changes };
    await assert.rejects(requestProgram(signal), /Invalid training program/);
  }
});

test("endgame presets exhaust new matching puzzles before reusing known ones", t => {
  const { db, catalog } = databases(t);
  db.exec(`INSERT INTO reviews VALUES ('Rwhite0', '2000-01-01', 1, '2000-01-04')`);
  for (const ending of ["Rooks", "Pawns", "All endgames"]) {
    startProgram(db, catalog, { ...setup, opening: 0, ending });
    const { id } = readProgram(db);
    const rows = db.prepare("SELECT puzzle FROM program_puzzles WHERE program = ?").all(id);
    assert.ok(rows.every(row => !row.puzzle.startsWith("O") && row.puzzle !== "Rwhite0"));
    if (ending !== "All endgames") assert.ok(rows.every(row => row.puzzle.startsWith(ending[0])));
    endProgram(db, id);
    assert.equal(readProgram(db), null);
  }
  startProgram(db, catalog, { ...setup, opening: 0, ending: "Rooks" });
  db.exec("INSERT OR IGNORE INTO reviews SELECT puzzle, '2000-01-01', 1, '2000-01-04' FROM program_puzzles");
  endProgram(db, readProgram(db).id);
  startProgram(db, catalog, { ...setup, opening: 0, ending: "Rooks" });
  assert.equal(readProgram(db).done, 0);
});

test("an assisted step survives resume, ignores stale results and advances atomically", t => {
  const { db, catalog } = databases(t);
  startProgram(db, catalog, setup);
  const original = readProgram(db);
  const miss = answer(original, { solved: false, mistaken: true });
  assert.ok(isResult(miss));
  assert.equal(isResult({ ...miss, program: { id: 1, step: -1 } }), false);
  assert.throws(() => saveResult(db, answer(original, { puzzleId: "other" })), /Unexpected/);
  assert.throws(() => saveResult(db, answer(original, { program: { id: 1, step: 50 } })), /Unexpected/);
  saveResult(db, miss);
  const resumed = readProgram(db);
  assert.equal(resumed.done, 0);
  assert.deepEqual({ ...resumed.rounds[0] }, { attempts: 1, solved: 0, averageMs: 0 });
  assert.equal(resumed.next.mistaken, true);
  assert.equal(resumed.next.elapsedMs, 2000);
  const attempt = puzzleAttempt(resumed.next.puzzle, miss.side, result => saveResult(db, result), miss.program, resumed.next);
  attempt.record("hint");
  db.exec("CREATE TRIGGER broken BEFORE UPDATE ON programs BEGIN SELECT RAISE(ABORT, 'unavailable'); END");
  assert.throws(() => saveResult(db, answer(original)), /unavailable/);
  assert.equal(readProgram(db).next.hinted, true);
  db.exec("DROP TRIGGER broken");
  attempt.record("success");
  saveResult(db, answer(original));
  saveResult(db, miss);
  assert.equal(readProgram(db).done, 1);
  assert.equal(readProgram(db).today, 1);
  const stats = readStats(db, "Today").puzzles;
  assert.equal(stats.solved, 0);
  assert.equal(stats.attempts, 1);
  endProgram(db, original.id);
  assert.equal(readStats(db, "Today").puzzles.solved, 0);
});

test("a miss stays on its original day when the program step is finished after midnight", t => {
  const { db, catalog } = databases(t);
  startProgram(db, catalog, setup);
  const program = readProgram(db);
  const miss = answer(program, { solved: false, mistaken: true });
  const yesterday = new Date(2026, 2, 28);
  const today = new Date(2026, 2, 29);
  const midnight = today.getTime() / 1000;
  saveResult(db, miss, midnight - 1);
  assert.equal(readStats(db, "Calendar", yesterday).puzzles.attempts, 1);
  // Another tab can finish this step without knowing about the first tab's miss.
  saveResult(db, answer(program), midnight);
  saveResult(db, answer(program), new Date(2026, 2, 30).getTime() / 1000);
  assert.equal(readStats(db, "Calendar", yesterday).puzzles.attempts, 1);
  assert.equal(readStats(db, "Calendar", yesterday).puzzles.solved, 0);
  assert.equal(readStats(db, "Calendar", today).puzzles.attempts, 0);
  assert.equal(readProgram(db, yesterday).today, 0);
  assert.equal(readProgram(db, today).today, 1);
  assert.deepEqual({ ...db.prepare("SELECT day, streak, due FROM reviews").get() },
    { day: "2026-03-29", streak: 0, due: "2026-03-30" });
});

test("every pass repeats the saved positions even if the puzzle catalog changes", t => {
  const { db, catalog } = databases(t);
  startProgram(db, catalog, setup);
  catalog.exec("DROP TABLE puzzles");
  const order = [];
  for (let pass = 0; pass < passes; pass++) {
    for (let slot = 0; slot < setup.size; slot++) {
      const current = readProgram(db);
      assert.equal(current.done, pass * setup.size + slot);
      if (pass === 0) order.push(current.next.puzzle);
      else assert.deepEqual(current.next.puzzle, order[slot]);
      saveResult(db, answer(current, { hinted: slot === 0, elapsedMs: 5000 - pass * 1000 + (slot === 0 ? 5000 : 0) }));
    }
    const round = readProgram(db).rounds[pass];
    assert.deepEqual({ ...round }, { attempts: 50, solved: 49, averageMs: 5000 - pass * 1000 });
  }
  const complete = readProgram(db);
  assert.equal(complete.done, 200);
  assert.equal(complete.next, null);
  const stats = readStats(db, "All time");
  assert.equal(stats.puzzles.repeats, 150);
  assert.deepEqual(stats.topics.map(row => [row.topic, row.attempts]), [
    ["Personal Opening", 120], ["Pawn endgame", 40], ["Rook endgame", 40],
  ]);
  assert.equal(stats.topics.reduce((sum, row) => sum + row.solved, 0), 196);
  startProgram(db, databases(t).catalog, setup);
  assert.equal(readProgram(db).done, 0);
  assert.equal(readStats(db, "All time").puzzles.attempts, 200);
});

test("JSON profiles preserve the program set and the current unfinished step", t => {
  const { catalog } = databases(t);
  const folder = mkdtempSync(join(tmpdir(), "chess-program-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const path = join(folder, "profile.json");
  const store = profileStore(path);
  const user = store.create();
  t.after(() => user.db.close());
  startProgram(user.db, catalog, setup);
  saveResult(user.db, answer(readProgram(user.db)));
  saveResult(user.db, answer(readProgram(user.db), { hinted: true, solved: false }));
  store.save(user);
  const file = JSON.parse(readFileSync(path, "utf8"));
  const reopened = parseProfile(file);
  t.after(() => reopened.db.close());
  assert.deepEqual(readProgram(reopened.db), readProgram(user.db));
  assert.throws(() => parseProfile({ ...file, program_puzzles: file.program_puzzles.slice(1) }));
});
