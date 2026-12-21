import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isResult, openProgress, readStats, saveResult } from "../server/progress.ts";
import { serveProgress } from "../server/local.ts";
import { coordinateRun, drillAttempt, puzzleAttempt } from "../src/ui/attempts.ts";
import { drills } from "../src/drills.ts";
import { starterPuzzles } from "../src/ui/starter-puzzles.ts";

function database(t) {
  const db = openProgress(":memory:");
  t.after(() => db.close());
  return db;
}

function clean(puzzleId = "abc01") {
  return {
    id: crypto.randomUUID(), kind: "puzzle", side: "black", rating: 1100, puzzleId,
    hinted: false, mistaken: false, solved: true, elapsedMs: 12000,
  };
}

function day(number) {
  return new Date(2026, 0, number, 12).getTime() / 1000;
}

test("a standalone save reopens without the catalog and rejects newer versions", t => {
  const folder = mkdtempSync(join(tmpdir(), "chess-save-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const path = join(folder, "progress.sqlite");
  const db = openProgress(path);
  const result = clean();
  saveResult(db, result);
  db.close();
  const reopened = openProgress(path);
  saveResult(reopened, result);
  assert.equal(readStats(reopened, "All time").puzzles.attempts, 1);
  reopened.exec("PRAGMA user_version = 3");
  reopened.close();
  assert.throws(() => openProgress(path), /version/);
});

test("solves are timed while active and a retry or replay cannot erase a hint or mistake", t => {
  const db = database(t);
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const results = [];
  const attempt = puzzleAttempt(starterPuzzles[0], "white", result => {
    results.push(result);
    saveResult(db, result);
  });
  attempt.resume();
  now = 300;
  attempt.record("failure");
  assert.equal(attempt.solved(), false);
  attempt.record("failure");
  attempt.pause();
  now = 18000;
  attempt.resume();
  attempt.record("hint");
  now = 18200;
  attempt.record("success");
  assert.equal(attempt.solved(), true);
  attempt.record("success");
  attempt.record("failure");
  assert.equal(results.length, 3);
  assert.ok(results.every(isResult));
  saveResult(db, results[0]);
  assert.deepEqual({ ...db.prepare("SELECT elapsed_ms, hinted, mistaken, solved FROM puzzle_attempts").get() },
    { elapsed_ms: 500, hinted: 1, mistaken: 1, solved: 1 });
  assert.deepEqual({ ...readStats(db, "Today").puzzles },
    { attempts: 1, clean: 0, assisted: 1, repeats: 0, averageMs: 0 });
});

test("review intervals advance on distinct local days and reset after a miss", t => {
  const db = database(t);
  const review = () => db.prepare("SELECT streak, julianday(due) - julianday(day) AS days FROM reviews").get();
  for (const [index, days] of [3, 7, 14, 30, 90, 90].entries()) {
    saveResult(db, clean(), day(index + 1));
    saveResult(db, clean(), day(index + 1));
    assert.deepEqual({ ...review() }, { streak: index + 1, days });
  }
  saveResult(db, { ...clean(), solved: false, mistaken: true }, day(7));
  saveResult(db, clean(), day(7));
  assert.deepEqual({ ...review() }, { streak: 0, days: 1 });
  saveResult(db, clean(), day(8));
  assert.equal(review().days, 3);
  const now = new Date(day(8) * 1000);
  assert.equal(readStats(db, "Today", now).puzzles.attempts, 1);
  assert.equal(readStats(db, "7 days", now).puzzles.attempts, 13);
  assert.deepEqual({ ...readStats(db, "All time", now).puzzles },
    { attempts: 15, repeats: 14, clean: 14, assisted: 0, averageMs: 12000 });
});

test("a free practice hint followed by a later solve counts once on the solve date", t => {
  const db = database(t);
  const attempt = { ...clean(), hinted: true };
  saveResult(db, { ...attempt, solved: false }, day(1));
  saveResult(db, attempt, day(2));
  saveResult(db, attempt, day(3));
  const stats = readStats(db, "Calendar", new Date(day(2) * 1000));
  assert.equal(stats.puzzles.assisted, 1);
  assert.deepEqual(stats.activity.map(row => row.day), [2]);
  assert.equal(db.prepare("SELECT due FROM reviews").get().due, "2026-01-03");
});

test("attempt and review writes roll back together", t => {
  const db = database(t);
  db.exec("CREATE TRIGGER broken BEFORE INSERT ON reviews BEGIN SELECT RAISE(ABORT, 'unavailable'); END");
  assert.throws(() => saveResult(db, clean()), /unavailable/);
  assert.equal(readStats(db, "Today").puzzles.attempts, 0);
});

test("each drill start records only its first completion, even after undoing a failure", t => {
  const db = database(t);
  const selection = { drill: drills[0], index: 2, side: "black" };
  const save = result => {
    assert.ok(isResult(result));
    assert.equal(result.complete, true);
    saveResult(db, result);
    saveResult(db, result);
  };
  const first = drillAttempt(selection, save);
  first(false);
  first(true);
  first(true);
  drillAttempt(selection, save)(false);
  drillAttempt(selection, save)(true);
  assert.deepEqual({ ...readStats(db, "Today").drills[0] }, { name: "Queen", complete: 2 });
});

test("failed drills in existing saves add no techniques, counts or active days", t => {
  const db = database(t);
  const result = { id: crypto.randomUUID(), kind: "drill", name: "Queen", position: 0, side: "white" };
  saveResult(db, { ...result, complete: false }, day(1));
  assert.equal(db.prepare("SELECT count(*) AS count FROM drill_attempts").get().count, 0);
  db.prepare("INSERT INTO drill_attempts VALUES (?, ?, ?, 0, 'white', 0)").run("old1", day(1), "Rook");
  db.prepare("INSERT INTO drill_attempts VALUES (?, ?, ?, 0, 'white', 0)").run("old2", day(2), "Queen");
  saveResult(db, { ...result, complete: true }, day(2));
  const stats = readStats(db, "Calendar", new Date(day(2) * 1000));
  assert.deepEqual(stats.activity.map(row => ({ ...row })), [{ day: 2, puzzles: 0, drills: 1, coordinates: 0 }]);
  assert.deepEqual(readStats(db, "All time").drills.map(row => ({ ...row })), [{ name: "Queen", complete: 1 }]);
});

test("only full squares count, splitting by side and ignoring short runs for personal bests", t => {
  const db = database(t);
  let now = 0;
  t.mock.method(performance, "now", () => now);
  const run = coordinateRun(result => {
    assert.ok(isResult(result));
    saveResult(db, result);
    saveResult(db, result);
  });
  for (const targets of [8, 56, 63]) {
    run.begin("white", targets);
    run.answer(true);
    run.finish();
  }
  run.begin("white", 64);
  run.finish();
  run.begin("white", 64);
  run.answer(true);
  now = 100;
  run.finish();
  run.finish();
  run.begin("black", 64);
  run.answer(true);
  run.answer(false);
  now += 30000;
  run.finish();
  const rows = readStats(db, "Today").coordinates;
  assert.equal(rows.length, 2);
  assert.deepEqual({ ...rows.find(row => row.side === "white") },
    { side: "white", elapsedMs: 100, correct: 1, missed: 0, best: 0 });
  assert.deepEqual({ ...rows.find(row => row.side === "black") },
    { side: "black", elapsedMs: 30000, correct: 1, missed: 1, best: 2 });
});

test("invalid results and nonlocal requests are refused", async () => {
  for (const bad of [null, {}, { ...clean(), elapsedMs: -1 }, { ...clean(), solved: false },
    { ...clean(), side: "both" }, { ...clean(), puzzleId: "" }, { ...clean(), rating: 99999 },
    { ...clean(), kind: "drill", name: "Queen", position: 5, complete: true },
    { ...clean(), kind: "coordinates", correct: 0, missed: 0 }]) {
    assert.equal(isResult(bad), false);
  }
  const headers = { host: "localhost:5173", "x-chess-local": "1" };
  for (const [remoteAddress, extra] of [["192.0.2.1", {}], ["::1", { origin: "https://example.com" }],
    ["127.0.0.1", { host: "example.com" }], ["::1", { "x-chess-local": "" }]]) {
    const response = { setHeader() {}, writeHead(code) { return { end: () => code }; } };
    const request = { url: "/api/progress", socket: { remoteAddress }, headers: { ...headers, ...extra } };
    assert.equal(await serveProgress(request, response), 403);
  }
});

test("version one saves upgrade without losing history or the review schedule", t => {
  const folder = mkdtempSync(join(tmpdir(), "chess-upgrade-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const path = join(folder, "progress.sqlite");
  const db = openProgress(path);
  saveResult(db, clean());
  db.exec(`
    DROP INDEX program_attempt;
    ALTER TABLE puzzle_attempts DROP COLUMN program;
    ALTER TABLE puzzle_attempts DROP COLUMN step;
    DROP TABLE program_puzzles;
    DROP TABLE programs;
    PRAGMA user_version = 1;
  `);
  db.close();
  const upgraded = openProgress(path);
  t.after(() => upgraded.close());
  assert.equal(upgraded.prepare("PRAGMA user_version").get().user_version, 2);
  assert.equal(readStats(upgraded, "Today").puzzles.clean, 1);
  saveResult(upgraded, clean());
  assert.equal(readStats(upgraded, "Today").puzzles.repeats, 1);
});

test("calendar queries group all activities by local day and bound detail to one day", t => {
  const db = database(t);
  const date = new Date(2026, 2, 29);
  const start = date.getTime() / 1000;
  const end = new Date(2026, 2, 30).getTime() / 1000;
  saveResult(db, clean("one"), start - 1);
  saveResult(db, clean("two"), start);
  saveResult(db, clean("three"), end - 1);
  saveResult(db, clean("four"), end);
  saveResult(db, clean("five"), new Date(2026, 3, 1).getTime() / 1000);
  saveResult(db, { ...clean(), kind: "drill", name: "Rook", position: 0, complete: true }, start);
  saveResult(db, { ...clean(), kind: "coordinates", correct: 7, missed: 1 }, end);
  const stats = readStats(db, "Calendar", date);
  assert.deepEqual(stats.activity.map(row => ({ ...row })), [
    { day: 28, puzzles: 1, drills: 0, coordinates: 0 },
    { day: 29, puzzles: 2, drills: 1, coordinates: 0 },
    { day: 30, puzzles: 1, drills: 0, coordinates: 8 },
  ]);
  assert.equal(stats.puzzles.attempts, 2);
  assert.equal(stats.drills[0].complete, 1);
  assert.equal(stats.coordinates.length, 0);
  assert.equal(readStats(db, "Calendar", new Date(2026, 1, 1)).activity.length, 0);
});
