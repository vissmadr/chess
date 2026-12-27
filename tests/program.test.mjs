import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { parseProfile, profileStore } from "../server/profile.ts";
import { endProgram, readProgram, startProgram } from "../server/program.ts";
import { isResult, openProgress, saveResult } from "../server/progress.ts";
import { withPuzzleLookup } from "../server/puzzles.ts";
import { readStats } from "../server/stats.ts";
import { defaultProgram, isProgramSetup, passes, programMix } from "../src/program.ts";
import { starterPuzzles } from "../src/ui/puzzles/starter-puzzles.ts";
import { puzzleAttempt } from "../src/ui/attempts.ts";
import { ProfileChanged, requestProgram } from "../src/ui/local-progress.ts";

const setup = { ...defaultProgram, size: 50 };

function databases(t) {
  const db = openProgress();
  const catalog = new DatabaseSync(":memory:");
  t.after(() => {
    db.close();
    catalog.close();
  });
  catalog.exec(`
    CREATE TABLE puzzles(id TEXT UNIQUE, rating INTEGER, fen TEXT, moves TEXT, popularity INTEGER);
    CREATE VIRTUAL TABLE search USING fts5(tags, content='', detail=none, columnsize=0);
  `);
  const puzzle = catalog.prepare("INSERT INTO puzzles VALUES (?, ?, ?, ?, 90)");
  const search = catalog.prepare("INSERT INTO search(rowid, tags) VALUES (?, ?)");
  for (const [index, side] of ["white", "black"].entries()) {
    const { fen, moves } = starterPuzzles[index];
    for (const [prefix, theme] of [
      ["M", "personalOpening middlegame"], ["O", "personalOpening opening"], ["G", "middlegame"],
      ["R", "endgame rookEndgame"], ["P", "endgame pawnEndgame"], ["Q", "endgame queenEndgame"],
    ]) {
      const count = theme.startsWith("endgame") ? 10 : 32;
      for (let i = 0; i < count; i++) {
        const { lastInsertRowid } = puzzle.run(prefix + side + i, i === 31 ? 1501 : 1000, fen, moves);
        search.run(lastInsertRowid, `${side} ${theme} r10`);
      }
    }
  }
  const find = catalog.prepare("SELECT * FROM puzzles WHERE id = ?");
  return { db, catalog, lookup: id => find.get(id) };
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
  assert.deepEqual(programMix(defaultProgram).map(row => row.count), [420, 280, 0]);
  const mixed = { ...defaultProgram, repertoire: 40, unrestricted: 20 };
  assert.deepEqual(programMix(mixed).map(row => row.count), [280, 280, 140]);
  for (const change of [{ size: 0 }, { size: 75 }, { size: 1100 }, { daily: 5 }, { repertoire: 120 }, { repertoire: 55 },
    { unrestricted: -10 }, { unrestricted: 15 }, { unrestricted: 50 }, { unrestricted: null }, { min: 2200 }, { max: 3500 }]) {
    assert.equal(isProgramSetup({ ...setup, ...change }), false);
  }
});

test("sets enforce quotas, both colors, unique puzzles, exact ratings and availability", t => {
  const { db, catalog, lookup } = databases(t);
  assert.throws(() => startProgram(db, catalog, { ...setup, max: 975 }), /White has 0 of 15/);
  assert.equal(readProgram(db, lookup), null);
  startProgram(db, catalog, setup);
  assert.throws(() => startProgram(db, catalog, setup), /already running/);
  const rows = db.prepare("SELECT puzzle, rating FROM program_puzzles ORDER BY slot").all();
  assert.equal(new Set(rows.map(row => row.puzzle)).size, 50);
  assert.ok(rows.every(row => row.rating <= 1500));
  for (const side of ["white", "black"]) {
    const positions = rows.filter(row => row.puzzle.includes(side));
    assert.equal(positions.filter(row => row.puzzle.startsWith("M")).length, 15);
    assert.equal(positions.filter(row => /^[RPQ]/.test(row.puzzle)).length, 10);
  }
});

test("every supported split balances both colors, including odd topic counts", t => {
  const { db, catalog, lookup } = databases(t);
  for (let repertoire = 0; repertoire <= 100; repertoire += 10) {
    for (let unrestricted = 0; unrestricted <= 100 - repertoire; unrestricted += 10) {
      const settings = { ...setup, repertoire, unrestricted };
      assert.ok(isProgramSetup(settings));
      startProgram(db, catalog, settings);
      const program = readProgram(db, lookup);
      assert.equal(program.unrestricted, unrestricted);
      const rows = db.prepare("SELECT puzzle, topic, rating FROM program_puzzles WHERE program = ?").all(program.id);
      assert.equal(new Set(rows.map(row => row.puzzle)).size, 50);
      assert.ok(rows.every(row => row.rating <= 1500));
      assert.equal(rows.filter(row => row.puzzle.includes("white")).length, 25);
      assert.equal(rows.filter(row => row.puzzle.includes("black")).length, 25);
      for (const { name, count } of programMix(settings)) {
        const matches = rows.filter(row => row.topic === name);
        assert.equal(matches.length, count);
        const white = matches.filter(row => row.puzzle.includes("white")).length;
        assert.ok(Math.abs(white - count / 2) <= 0.5);
        if (name === "Repertoire") assert.ok(matches.every(row => row.puzzle.startsWith("M")));
        if (name === "Endgames") assert.ok(matches.every(row => /^[RPQ]/.test(row.puzzle)));
      }
      endProgram(db, program.id);
    }
  }
});

test("Any draws from every phase, including puzzles outside both targeted pools", t => {
  const { db, catalog } = databases(t);
  catalog.exec("DELETE FROM puzzles WHERE id NOT LIKE 'G%'");
  startProgram(db, catalog, { ...setup, repertoire: 0, unrestricted: 100 });
  const rows = db.prepare("SELECT puzzle, topic FROM program_puzzles").all();
  assert.equal(rows.length, 50);
  assert.ok(rows.every(row => row.topic === "Any" && row.puzzle.startsWith("G")));
});

test("mislabeled solver colors cannot fill a quota", t => {
  const { db, catalog, lookup } = databases(t);
  const black = starterPuzzles[1];
  catalog.prepare("UPDATE puzzles SET fen = ?, moves = ? WHERE id LIKE 'Mwhite%'").run(black.fen, black.moves);
  t.mock.method(console, "warn", () => {});
  assert.throws(() => startProgram(db, catalog, setup), /White has 0 of 15/);
  assert.equal(readProgram(db, lookup), null);
});

test("the browser rejects inconsistent pass totals and unsavable positions", async t => {
  const { db, catalog, lookup } = databases(t);
  startProgram(db, catalog, setup);
  saveResult(db, answer(readProgram(db, lookup)));
  const program = readProgram(db, lookup);
  let response = program;
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  const { signal } = new AbortController();
  assert.equal((await requestProgram(signal)).done, 1);
  response = readProgram(db, () => undefined);
  assert.equal((await requestProgram(signal)).next.missing, program.next.puzzle.id);
  const puzzle = { ...program.next.puzzle, id: "invalid id" };
  for (const changes of [{ done: 0 }, { done: 1.5 }, { id: 0 }, { rounds: [] }, { next: null },
    { topics: [] }, { topics: [{ name: "Repertoire", count: 51 }] }, { topics: [{ name: " ", count: 50 }] },
    { rounds: [{ attempts: 1, solved: 2, averageMs: 2000 }] }, { next: { ...program.next, puzzle } }]) {
    response = { ...program, ...changes };
    await assert.rejects(requestProgram(signal), /Invalid training program/);
  }
});

test("loading or starting a program detects a profile change", async t => {
  t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 412 }));
  const { signal } = new AbortController();
  await assert.rejects(requestProgram(signal), ProfileChanged);
  await assert.rejects(requestProgram(signal, setup), ProfileChanged);
});

test("100% repertoire requires both the personal setup and the middlegame tag", t => {
  const { db, catalog } = databases(t);
  startProgram(db, catalog, { ...setup, repertoire: 100 });
  const rows = db.prepare("SELECT puzzle, topic FROM program_puzzles").all();
  assert.equal(rows.length, 50);
  assert.ok(rows.every(row => row.puzzle.startsWith("M") && row.topic === "Repertoire"));
});

test("0% repertoire uses all endgames and exhausts fresh matches before repeats", t => {
  const { db, catalog, lookup } = databases(t);
  const endgames = { ...setup, repertoire: 0 };
  db.exec("INSERT INTO reviews VALUES ('Rwhite0', '2000-01-01', 1, '2000-01-04')");
  startProgram(db, catalog, endgames);
  const rows = db.prepare("SELECT puzzle, topic FROM program_puzzles").all();
  assert.equal(rows.length, 50);
  assert.ok(rows.every(row => row.topic === "Endgames" && row.puzzle !== "Rwhite0"));
  // Only ten puzzles per type and color, so all three types must contribute.
  assert.deepEqual(new Set(rows.map(row => row.puzzle[0])), new Set(["R", "P", "Q"]));
  db.exec("INSERT OR IGNORE INTO reviews SELECT puzzle, '2000-01-01', 1, '2000-01-04' FROM program_puzzles");
  endProgram(db, readProgram(db, lookup).id);
  assert.equal(readProgram(db, lookup), null);
  startProgram(db, catalog, endgames);
  assert.equal(readProgram(db, lookup).done, 0);
});

test("an assisted step survives resume, ignores stale results and advances atomically", t => {
  const { db, catalog, lookup } = databases(t);
  startProgram(db, catalog, setup);
  const original = readProgram(db, lookup);
  const miss = answer(original, { solved: false, mistaken: true });
  assert.ok(isResult(miss));
  assert.equal(isResult({ ...miss, program: { id: 1, step: -1 } }), false);
  assert.throws(() => saveResult(db, answer(original, { puzzleId: "other" })), /Unexpected/);
  assert.throws(() => saveResult(db, answer(original, { program: { id: 1, step: 50 } })), /Unexpected/);
  saveResult(db, miss);
  const resumed = readProgram(db, lookup);
  assert.equal(resumed.done, 0);
  assert.deepEqual({ ...resumed.rounds[0] }, { attempts: 1, solved: 0, averageMs: 0 });
  assert.equal(resumed.next.mistaken, true);
  assert.equal(resumed.next.elapsedMs, 2000);
  const attempt = puzzleAttempt(resumed.next.puzzle, miss.side, result => saveResult(db, result), miss.program, resumed.next);
  attempt.record("hint");
  db.exec("CREATE TRIGGER broken BEFORE UPDATE ON programs BEGIN SELECT RAISE(ABORT, 'unavailable'); END");
  assert.throws(() => saveResult(db, answer(original)), /unavailable/);
  assert.equal(readProgram(db, lookup).next.hinted, true);
  db.exec("DROP TRIGGER broken");
  attempt.record("success");
  saveResult(db, answer(original));
  saveResult(db, miss);
  assert.equal(readProgram(db, lookup).done, 1);
  assert.equal(readProgram(db, lookup).today, 1);
  const stats = readStats(db, "Today").puzzles;
  assert.equal(stats.solved, 0);
  assert.equal(stats.attempts, 1);
  endProgram(db, original.id);
  assert.equal(readStats(db, "Today").puzzles.solved, 0);
});

test("a miss stays on its original day when the program step is finished after midnight", t => {
  const { db, catalog, lookup } = databases(t);
  startProgram(db, catalog, setup);
  const program = readProgram(db, lookup);
  const miss = answer(program, { solved: false, mistaken: true });
  const yesterday = new Date(2026, 2, 28);
  const today = new Date(2026, 2, 29);
  const midnight = today.getTime() / 1000;
  saveResult(db, miss, midnight - 1);
  assert.equal(readStats(db, "Today", yesterday).puzzles.attempts, 1);
  // Another tab can finish this step without knowing about the first tab's miss.
  saveResult(db, answer(program), midnight);
  saveResult(db, answer(program), new Date(2026, 2, 30).getTime() / 1000);
  assert.equal(readStats(db, "Today", yesterday).puzzles.attempts, 1);
  assert.equal(readStats(db, "Today", yesterday).puzzles.solved, 0);
  assert.equal(readStats(db, "Today", today).puzzles.attempts, 0);
  assert.equal(readProgram(db, lookup, yesterday).today, 0);
  assert.equal(readProgram(db, lookup, today).today, 1);
  assert.deepEqual({ ...db.prepare("SELECT day, streak, due FROM reviews").get() },
    { day: "2026-03-29", streak: 0, due: "2026-03-30" });
});

test("every pass repeats the saved order and ratings even when catalog ratings change", t => {
  const { db, catalog, lookup } = databases(t);
  startProgram(db, catalog, setup);
  catalog.exec("UPDATE puzzles SET rating = 2000");
  const order = [];
  for (let pass = 0; pass < passes; pass++) {
    for (let slot = 0; slot < setup.size; slot++) {
      const current = readProgram(db, lookup);
      assert.equal(current.done, pass * setup.size + slot);
      assert.equal(current.next.puzzle.rating, 1000);
      if (pass === 0) order.push(current.next.puzzle);
      else assert.deepEqual(current.next.puzzle, order[slot]);
      saveResult(db, answer(current, { hinted: slot === 0, elapsedMs: 5000 - pass * 1000 + (slot === 0 ? 5000 : 0) }));
    }
    const round = readProgram(db, lookup).rounds[pass];
    assert.deepEqual({ ...round }, { attempts: 50, solved: 49, averageMs: 5000 - pass * 1000 });
  }
  const complete = readProgram(db, lookup);
  assert.equal(complete.done, 200);
  assert.equal(complete.next, null);
  const stats = readStats(db, "All time");
  assert.deepEqual({ ...stats.puzzles }, { attempts: 200, repeats: 150, solved: 196, averageMs: 3500 });
  startProgram(db, databases(t).catalog, setup);
  assert.equal(readProgram(db, lookup).done, 0);
  assert.equal(readStats(db, "All time").puzzles.attempts, 200);
});

function savedProgram(t) {
  const folder = mkdtempSync(join(tmpdir(), "chess-program-"));
  const store = profileStore(join(folder, "profile.json"));
  const user = store.create();
  t.after(() => {
    store.close();
    rmSync(folder, { recursive: true });
  });
  return { store, user };
}

test("a completed program opens without the catalog and rejects a pending fifth pass", t => {
  const { catalog, lookup } = databases(t);
  const { store, user } = savedProgram(t);
  startProgram(user.db, catalog, { ...setup, repertoire: 40, unrestricted: 20 });
  for (let step = 0; step < setup.size * passes; step++) {
    saveResult(user.db, answer(readProgram(user.db, lookup)));
  }
  store.save(user);
  const file = JSON.parse(readFileSync(store.path, "utf8"));
  const reopened = parseProfile(file);
  t.after(() => reopened.db.close());
  const complete = readProgram(reopened.db, () => assert.fail("Unexpected catalog lookup"));
  assert.equal(complete.next, null);
  assert.equal(complete.unrestricted, 20);
  assert.deepEqual(programMix(complete).map(row => row.count), [20, 20, 10]);
  assert.equal(complete.rounds.length, passes);

  const { rows, columns } = file.puzzle_attempts;
  const extra = [...rows[0]];
  extra[columns.indexOf("id")] = crypto.randomUUID();
  extra[columns.indexOf("hinted")] = 1;
  extra[columns.indexOf("step")] = complete.done;
  extra[columns.indexOf("finished_at")] = null;
  rows.push(extra);
  assert.throws(() => parseProfile(file), /Invalid program progress/);
});

test("JSON profiles preserve the program set and the current unfinished step", t => {
  const { catalog, lookup } = databases(t);
  const { store, user } = savedProgram(t);
  startProgram(user.db, catalog, { ...setup, daily: 150, repertoire: 50 });
  saveResult(user.db, answer(readProgram(user.db, lookup)));
  saveResult(user.db, answer(readProgram(user.db, lookup), { hinted: true, solved: false }));
  store.save(user);
  const file = JSON.parse(readFileSync(store.path, "utf8"));
  assert.equal(file.programs.columns.pop(), "unrestricted");
  for (const row of file.programs.rows) assert.equal(row.pop(), 0);
  const reopened = parseProfile(file);
  t.after(() => reopened.db.close());
  const resumed = readProgram(reopened.db, lookup);
  assert.deepEqual(resumed, readProgram(user.db, lookup));
  assert.equal(resumed.unrestricted, 0);
  assert.equal(resumed.topics.find(topic => topic.name === "Any").count, 0);
  assert.deepEqual(programMix(resumed).map(row => row.count), [25, 25, 0]);
  assert.deepEqual(file.program_puzzles.columns, ["program", "slot", "puzzle", "rating", "topic"]);
  assert.equal("program_lines" in file, false);
  const missing = readProgram(reopened.db, () => undefined);
  assert.equal(missing.next.missing, readProgram(user.db, lookup).next.puzzle.id);
  assert.equal(missing.next.hinted, true);
  assert.equal(missing.done, 1);
  assert.deepEqual(readStats(reopened.db, "All time"), readStats(user.db, "All time"));
  const slots = file.program_puzzles.rows;
  const withSlots = rows => ({ ...file, program_puzzles: { ...file.program_puzzles, rows } });
  assert.throws(() => parseProfile(withSlots(slots.slice(1))), /Invalid program progress/);
  const extra = [1, setup.size, "extra", 1000, "Endgames"];
  assert.throws(() => parseProfile(withSlots([...slots, extra])), /Invalid program progress/);
  const later = [...file.programs.rows[0]];
  later[0] = 2;
  later[2] = later[1];
  later[3] = 0;
  assert.throws(() => parseProfile({
    ...withSlots([...slots, ...slots.map(([, ...row]) => [2, ...row])]),
    programs: { ...file.programs, rows: [...file.programs.rows, later] },
  }), /Invalid program progress/);
  slots[0][4] = " ";
  assert.throws(() => parseProfile(file), /Invalid program_puzzles/);
});

test("v1 migration keeps only active lines that cannot be recovered from the catalog", t => {
  const { db, catalog, lookup } = databases(t);
  startProgram(db, catalog, setup);
  const original = readProgram(db, lookup);
  saveResult(db, answer(original, { mistaken: true, solved: false }));
  const current = readProgram(db, lookup);
  const createdAt = new Date().toISOString();
  const file = {
    version: 1, id: crypto.randomUUID(), name: "Player", createdAt, updatedAt: createdAt, bookmark: null,
    programs: db.prepare("SELECT id, started, ended, done, size, daily, repertoire, min, max FROM programs").all(),
    program_puzzles: db.prepare("SELECT * FROM program_puzzles").all().map(row => {
      const { fen, moves } = lookup(row.puzzle);
      return { ...row, fen, moves };
    }),
    puzzle_attempts: db.prepare("SELECT id, at, puzzle, side, rating, elapsed_ms, hinted, mistaken, repeated, program, step, finished_at FROM puzzle_attempts").all(),
    reviews: db.prepare("SELECT * FROM reviews").all(), coordinates: [], drill_attempts: [], repertoire_lines: [],
  };
  catalog.prepare("DELETE FROM puzzles WHERE id = ?").run(current.next.puzzle.id);
  const folder = mkdtempSync(join(tmpdir(), "chess-import-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const path = join(folder, "catalog.sqlite");
  catalog.exec("UPDATE puzzles SET rating = 3500");
  catalog.prepare("VACUUM INTO ?").run(path);
  const user = parseProfile(file, path);
  const store = profileStore(join(folder, "profile.json"));
  store.save(user);
  store.close();
  const reopened = profileStore(store.path);
  t.after(() => reopened.close());
  const restored = reopened.load().db;
  assert.equal(restored.prepare("SELECT count(*) AS n FROM program_lines").get().n, 1);
  assert.deepEqual(withPuzzleLookup(find => readProgram(restored, find), path), current);
  const saved = JSON.parse(readFileSync(store.path, "utf8"));
  saved.programs.rows[0][2] = current.started;
  assert.throws(() => parseProfile(saved), /ended program/);
  saveResult(restored, answer(current));
  const next = withPuzzleLookup(find => readProgram(restored, find), path);
  assert.equal(next.next.puzzle.rating, 1000);
  endProgram(restored, current.id);
  assert.equal(restored.prepare("SELECT count(*) AS n FROM program_lines").get().n, 0);
});
