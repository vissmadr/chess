import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { isResult, openProgress, readStats, saveResult } from "../server/progress.ts";
import { serveProgress } from "../server/local.ts";
import { coordinateRun, drillAttempt, puzzleAttempt, repertoireAttempt } from "../src/ui/attempts.ts";
import { accuracy } from "../src/progress.ts";
import { defaults } from "../src/puzzles.ts";
import { readBookmark, saveBookmark } from "../src/ui/practice-bookmark.ts";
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
  reopened.exec("PRAGMA user_version = 5");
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
  assert.equal(attempt.state().solved, false);
  attempt.record("failure");
  attempt.pause();
  now = 18000;
  attempt.resume();
  attempt.record("hint");
  now = 18200;
  attempt.record("success");
  assert.equal(attempt.state().solved, true);
  attempt.record("success");
  attempt.record("failure");
  assert.equal(results.length, 3);
  assert.ok(results.every(isResult));
  saveResult(db, results[0]);
  assert.deepEqual({ ...db.prepare("SELECT elapsed_ms, hinted, mistaken, clean FROM puzzle_attempts").get() },
    { elapsed_ms: 500, hinted: 1, mistaken: 1, clean: 0 });
  assert.deepEqual({ ...readStats(db, "Today").puzzles },
    { attempts: 1, solved: 0, repeats: 0, averageMs: 0 });
});

test("hints and mistakes are misses even after finishing and do not affect solve time", t => {
  const db = database(t);
  saveResult(db, clean("one"));
  saveResult(db, { ...clean("two"), hinted: true, elapsedMs: 4000 });
  saveResult(db, { ...clean("three"), mistaken: true, elapsedMs: 8000 });
  saveResult(db, { ...clean("four"), solved: false, hinted: true });
  assert.deepEqual({ ...readStats(db, "All time").puzzles },
    { attempts: 4, solved: 1, repeats: 0, averageMs: 12000 });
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
    { attempts: 15, repeats: 14, solved: 14, averageMs: 12000 });
});

test("a free practice hint followed by a later finish counts once on the hint date", t => {
  const db = database(t);
  const attempt = { ...clean(), hinted: true };
  saveResult(db, { ...attempt, solved: false }, day(1));
  saveResult(db, attempt, day(2));
  saveResult(db, attempt, day(3));
  const stats = readStats(db, "Calendar", new Date(day(2) * 1000));
  assert.equal(stats.puzzles.attempts, 0);
  assert.deepEqual(stats.activity.map(row => [row.day, row.puzzles, row.solved]), [[1, 1, 0]]);
  assert.equal(db.prepare("SELECT due FROM reviews").get().due, "2026-01-03");
});

test("accuracy distinguishes no attempts from all misses and rounds to one decimal", () => {
  assert.equal(accuracy(0, 0), "—");
  assert.equal(accuracy(0, 4), "0%");
  assert.equal(accuracy(2, 3), "66.7%");
  assert.equal(accuracy(3, 3), "100%");
});

test("resuming free practice keeps untouched puzzles neutral and a miss under the original ID", t => {
  const db = database(t);
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = new Map();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key),
  } });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  });
  const page = { puzzles: starterPuzzles, cursor: "1.101" };
  const filters = { ...defaults, tags: ["personalOpening"], reviews: true };
  const save = result => saveResult(db, result);
  const attempt = puzzleAttempt(starterPuzzles[1], "black", save);
  attempt.resume();
  attempt.pause();
  saveBookmark(attempt.state(), filters, page, 1);
  const saved = readBookmark();
  assert.deepEqual(saved.filters, filters);
  assert.equal(saved.cursor, page.cursor);
  assert.deepEqual(saved.puzzles, starterPuzzles.slice(1));
  assert.equal(readStats(db, "All time").puzzles.attempts, 0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM reviews").get().n, 0);
  const resumed = puzzleAttempt(saved.puzzles[0], "black", save, undefined, saved.attempt);
  resumed.record("hint");
  saveBookmark(resumed.state(), filters, saved, 0);
  const missed = readBookmark();
  assert.ok(missed.attempt.hinted);
  const final = puzzleAttempt(missed.puzzles[0], "black", save, undefined, missed.attempt);
  final.record("failure");
  final.record("success");
  saveBookmark(final.state(), filters, missed, 0);
  assert.equal(readBookmark(), undefined);
  assert.equal(final.state().id, attempt.state().id);
  assert.deepEqual({ ...readStats(db, "All time").puzzles }, { attempts: 1, solved: 0, repeats: 0, averageMs: 0 });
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
  assert.equal(readStats(db, "Today").drills, 2);
});

test("failed drills in existing saves add no counts or active days", t => {
  const db = database(t);
  const result = { id: crypto.randomUUID(), kind: "drill", name: "Queen", position: 0, side: "white" };
  saveResult(db, { ...result, complete: false }, day(1));
  assert.equal(db.prepare("SELECT count(*) AS count FROM drill_attempts").get().count, 0);
  db.prepare("INSERT INTO drill_attempts VALUES (?, ?, ?, 0, 'white', 0)").run("old1", day(1), "Rook");
  db.prepare("INSERT INTO drill_attempts VALUES (?, ?, ?, 0, 'white', 0)").run("old2", day(2), "Queen");
  saveResult(db, { ...result, complete: true }, day(2));
  const stats = readStats(db, "Calendar", new Date(day(2) * 1000));
  assert.deepEqual(stats.activity.map(row => ({ ...row })), [{ day: 2, puzzles: 0, solved: 0, drills: 1, repertoire: 0, coordinates: 0 }]);
  const all = readStats(db, "All time", new Date(day(3) * 1000));
  assert.equal(all.drills, 1);
  assert.deepEqual(all.chart.map(bar => bar.drills), [1, 0]);
  assert.ok(all.chart.every(bar => bar.attempts === 0));
});

test("a repertoire line scores once per start, on either side, across retries and date ranges", t => {
  const db = database(t);
  const save = at => result => {
    assert.ok(isResult(result));
    saveResult(db, result, at);
    saveResult(db, result, at + 1);
  };
  const white = repertoireAttempt("white", save(day(1)));
  const black = repertoireAttempt("black", save(day(8)));
  white();
  white();
  assert.equal(readStats(db, "All time").repertoire, 1);
  black();
  black();
  repertoireAttempt("black", save(day(7)))();
  assert.deepEqual(db.prepare("SELECT side FROM repertoire_lines ORDER BY at").all().map(row => row.side),
    ["white", "black", "black"]);

  const now = new Date(day(8) * 1000);
  const today = readStats(db, "Today", now);
  const week = readStats(db, "7 days", now);
  assert.equal(today.repertoire, 1);
  assert.equal(week.repertoire, 2);
  assert.deepEqual(today.chart, week.chart);
  assert.deepEqual(week.chart.map(bar => bar.repertoire), [0, 0, 0, 0, 0, 1, 1]);
  const all = readStats(db, "All time", now);
  assert.equal(all.drills, 0);
  assert.equal(all.puzzles.attempts, 0);
  assert.equal(all.repertoire, 3);
  assert.deepEqual(all.chart.map(bar => bar.repertoire), [1, 0, 0, 0, 0, 0, 1, 1]);
  const calendar = readStats(db, "Calendar", now);
  assert.equal(calendar.repertoire, 1);
  assert.deepEqual(calendar.activity.map(row => [row.day, row.repertoire]), [[1, 1], [7, 1], [8, 1]]);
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
    ALTER TABLE puzzle_attempts DROP COLUMN clean;
    ALTER TABLE puzzle_attempts ADD COLUMN solved INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE puzzle_attempts DROP COLUMN finished_at;
    DROP INDEX program_attempt;
    ALTER TABLE puzzle_attempts DROP COLUMN program;
    ALTER TABLE puzzle_attempts DROP COLUMN step;
    DROP TABLE program_puzzles;
    DROP TABLE programs;
    DROP TABLE repertoire_lines;
    PRAGMA user_version = 1;
  `);
  db.close();
  const upgraded = openProgress(path);
  t.after(() => upgraded.close());
  assert.equal(upgraded.prepare("PRAGMA user_version").get().user_version, 4);
  assert.equal(readStats(upgraded, "Today").puzzles.solved, 1);
  saveResult(upgraded, clean());
  assert.equal(readStats(upgraded, "Today").puzzles.repeats, 1);
});

test("version three saves gain repertoire tracking without changing existing scores", t => {
  const folder = mkdtempSync(join(tmpdir(), "chess-upgrade-"));
  t.after(() => rmSync(folder, { recursive: true }));
  const path = join(folder, "progress.sqlite");
  const db = openProgress(path);
  saveResult(db, { ...clean(), hinted: true });
  saveResult(db, { ...clean(), kind: "drill", name: "Queen", position: 0, complete: true });
  db.exec("DROP TABLE repertoire_lines; PRAGMA user_version = 3");
  db.close();
  const upgraded = openProgress(path);
  t.after(() => upgraded.close());
  assert.equal(readStats(upgraded, "All time").repertoire, 0);
  repertoireAttempt("white", result => saveResult(upgraded, result))();
  const stats = readStats(upgraded, "All time");
  assert.equal(stats.puzzles.attempts, 1);
  assert.equal(stats.puzzles.solved, 0);
  assert.equal(stats.drills, 1);
  assert.equal(stats.repertoire, 1);
});

test("Today and 7 days share the same charts while their totals change at midnight", t => {
  const db = database(t);
  const midnight = new Date(2026, 0, 7);
  const start = midnight.getTime() / 1000;
  const drill = { ...clean(), kind: "drill", name: "Rook", position: 0, complete: true };
  saveResult(db, clean(), start - 1);
  saveResult(db, drill, start - 1);
  saveResult(db, { ...clean(), solved: false, hinted: true }, start);

  const today = readStats(db, "Today", midnight);
  const week = readStats(db, "7 days", midnight);
  assert.deepEqual(today.chart, week.chart);
  assert.equal(today.chart.length, 7);
  assert.deepEqual(today.chart.slice(-2).map(bar => [bar.attempts, bar.solved, bar.drills]),
    [[1, 1, 1], [1, 0, 0]]);
  assert.equal(today.puzzles.attempts, 1);
  assert.equal(today.puzzles.solved, 0);
  assert.equal(today.drills, 0);
  assert.equal(week.puzzles.attempts, 2);
  assert.equal(week.drills, 1);

  const tomorrow = readStats(db, "Today", new Date(2026, 0, 8));
  assert.equal(tomorrow.puzzles.attempts, 0);
  assert.deepEqual(tomorrow.chart.slice(0, 6), today.chart.slice(1));
  assert.equal(tomorrow.chart.at(-1).attempts, 0);
});

test("weekly bars and totals share local dates across year and daylight saving boundaries", t => {
  for (const date of [new Date(2026, 0, 3), new Date(2026, 2, 31), new Date(2026, 9, 27)]) {
    const db = database(t);
    const midnight = offset => new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
    const start = midnight(-6).getTime() / 1000;
    const end = midnight(1).getTime() / 1000;
    saveResult(db, clean(), start - 1);
    saveResult(db, clean(), start);
    saveResult(db, { ...clean(), solved: false, hinted: true }, start + 1);
    saveResult(db, { ...clean(), mistaken: true }, end - 1);
    saveResult(db, clean(), end);
    for (const at of [start - 1, start, end - 2, end - 1, end]) {
      saveResult(db, { ...clean(), kind: "drill", name: "Queen", position: 0, complete: true }, at);
    }
    const stats = readStats(db, "7 days", date);
    assert.deepEqual(readStats(db, "Today", date).chart, stats.chart);
    assert.equal(stats.chart.length, 7);
    for (const [index, bar] of stats.chart.entries()) {
      assert.equal(bar.from, midnight(index - 6).getTime() / 1000);
      assert.equal(bar.to, midnight(index - 5).getTime() / 1000);
      assert.equal(bar.attempts, index === 0 ? 2 : index === 6 ? 1 : 0);
      assert.equal(bar.solved, index === 0 ? 1 : 0);
      assert.equal(bar.drills, index === 0 ? 1 : index === 6 ? 2 : 0);
    }
    assert.equal(stats.puzzles.attempts, 3);
    assert.equal(stats.puzzles.solved, 1);
    assert.equal(stats.drills, 3);
    assert.ok(readStats(db, "7 days", midnight(-14)).chart.every(bar => bar.attempts === 0));
  }
});

test("all-time bars include idle days and group longer histories without losing attempts", t => {
  const db = database(t);
  const now = new Date(day(3) * 1000);
  assert.equal(readStats(db, "All time", now).chart[0].attempts, 0);
  saveResult(db, clean(), day(1));
  saveResult(db, { ...clean(), solved: false, hinted: true }, day(3));
  assert.deepEqual(readStats(db, "All time", now).chart.map(bar => [bar.attempts, bar.solved]),
    [[1, 1], [0, 0], [1, 0]]);
  for (let i = 4; i <= 800; i++) saveResult(db, clean(), day(i));
  const stats = readStats(db, "All time", new Date(day(801) * 1000));
  assert.equal(stats.chart.length, 10);
  assert.equal(stats.chart[0].from, new Date(2026, 0, 1).getTime() / 1000);
  assert.equal(stats.chart.at(-1).to, new Date(2026, 0, 802).getTime() / 1000);
  for (let i = 1; i < stats.chart.length; i++) assert.equal(stats.chart[i - 1].to, stats.chart[i].from);
  assert.equal(stats.chart.reduce((sum, bar) => sum + bar.attempts, 0), stats.puzzles.attempts);
  assert.equal(stats.chart.reduce((sum, bar) => sum + bar.solved, 0), stats.puzzles.solved);
  assert.deepEqual(readStats(db, "Calendar", now).chart, []);
});

test("all-time graphs share intervals from the first completion through the last training result", t => {
  const db = database(t);
  for (const at of [day(1), day(2), day(3), day(20)]) {
    saveResult(db, { ...clean(), kind: "drill", name: "Rook", position: 0, complete: true }, at);
  }
  saveResult(db, clean(), day(3));
  const stats = readStats(db, "All time", new Date(day(18) * 1000));
  assert.equal(stats.chart.length, 10);
  assert.deepEqual(stats.chart.map(bar => bar.drills), [2, 1, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(stats.chart[1].solved, 1);
  assert.equal(stats.chart.reduce((sum, bar) => sum + bar.drills, 0), stats.drills);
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
    { day: 28, puzzles: 1, solved: 1, drills: 0, repertoire: 0, coordinates: 0 },
    { day: 29, puzzles: 2, solved: 2, drills: 1, repertoire: 0, coordinates: 0 },
    { day: 30, puzzles: 1, solved: 1, drills: 0, repertoire: 0, coordinates: 8 },
  ]);
  assert.equal(stats.puzzles.attempts, 2);
  assert.equal(stats.drills, 1);
  assert.equal(stats.coordinates.length, 0);
  assert.equal(readStats(db, "Calendar", new Date(2026, 1, 1)).activity.length, 0);
});
