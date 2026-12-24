import assert from "node:assert/strict";
import { test } from "node:test";
import { saveResult } from "../server/progress.ts";
import { fetchStats } from "../src/ui/local-progress.ts";
import { readStats } from "../server/stats.ts";
import { clean, coordinateResult, database, day, drillResult } from "./progress-fixtures.mjs";

test("Today shows hourly activity across midnight but totals only the new day", t => {
  const db = database(t);
  const midnight = new Date(2026, 0, 7);
  const start = midnight.getTime() / 1000;
  const drill = drillResult();
  saveResult(db, clean(), start - 1);
  saveResult(db, drill, start - 1);
  saveResult(db, { ...clean(), solved: false, hinted: true }, start);

  const today = readStats(db, "Today", midnight);
  const week = readStats(db, "7 days", midnight);
  assert.equal(today.chart.length, 24);
  assert.deepEqual(today.chart.slice(-2).map(bar => [bar.attempts, bar.solved, bar.drills]),
    [[1, 1, 1], [1, 0, 0]]);
  assert.equal(today.puzzles.attempts, 1);
  assert.equal(today.puzzles.solved, 0);
  assert.equal(today.drills, 0);
  assert.equal(week.puzzles.attempts, 2);
  assert.equal(week.drills, 1);

  const tomorrow = readStats(db, "Today", new Date(2026, 0, 8));
  assert.equal(tomorrow.puzzles.attempts, 0);
  assert.equal(tomorrow.chart[0].from, start + 3600);
  assert.ok(tomorrow.chart.every(bar => !bar.attempts));
  assert.equal(tomorrow.chart.at(-1).attempts, 0);
});

test("Today rolls by whole hours across clock changes and keeps empty hours", t => {
  for (const now of [new Date(2026, 2, 29, 9, 37, 15, 123), new Date(2026, 9, 25, 9, 37, 15, 123)]) {
    const db = database(t);
    const current = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 9).getTime() / 1000;
    const first = current - 23 * 3600;
    for (const at of [first - 1, first, first + 3599, first + 3600, current]) saveResult(db, clean(), at);
    saveResult(db, coordinateResult(), current - 1);
    const { chart } = readStats(db, "Today", now);
    assert.equal(chart.length, 24);
    for (const [i, bar] of chart.entries()) {
      assert.equal(bar.from, first + i * 3600);
      assert.equal(bar.to, bar.from + 3600);
    }
    assert.deepEqual(chart.slice(0, 3).map(bar => bar.attempts), [2, 1, 0]);
    assert.equal(chart.at(-2).correct, 7);
    assert.equal(chart.at(-1).attempts, 1);
    const next = readStats(db, "Today", new Date((current + 3600) * 1000));
    assert.deepEqual(next.chart.slice(0, -1), chart.slice(1));
  }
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
      saveResult(db, drillResult(), at);
    }
    const stats = readStats(db, "7 days", date);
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
});

test("all-time graphs share intervals from the first completion through the last training result", t => {
  const db = database(t);
  for (const at of [day(1), day(2), day(3), day(20)]) {
    saveResult(db, drillResult(), at);
  }
  saveResult(db, clean(), day(3));
  const stats = readStats(db, "All time", new Date(day(18) * 1000));
  assert.equal(stats.chart.length, 10);
  assert.deepEqual(stats.chart.map(bar => bar.drills), [2, 1, 0, 0, 0, 0, 0, 0, 0, 1]);
  assert.equal(stats.chart[1].solved, 1);
  assert.equal(stats.chart.reduce((sum, bar) => sum + bar.drills, 0), stats.drills);
});

test("Stats accepts the matching response and rejects missing dates or malformed counts", async t => {
  const db = database(t);
  const date = new Date(2024, 1, 29);
  const { signal } = new AbortController();
  const response = readStats(db, "Today", date);
  t.mock.method(globalThis, "fetch", async () => Response.json(response));
  assert.equal((await fetchStats("Today", signal)).data.chart.length, 24);
  response.chart[0].attempts = -1;
  await assert.rejects(fetchStats("Today", signal), /training stats/);
  response.chart[0].attempts = 0;
  response.chart.pop();
  await assert.rejects(fetchStats("Today", signal), /training stats/);
});

test("coordinate bars combine both sides and set the chart bounds without other training", t => {
  const db = database(t);
  saveResult(db, coordinateResult(), day(1));
  saveResult(db, coordinateResult(), day(7));
  saveResult(db, { ...coordinateResult(), side: "white", correct: 3, missed: 2 }, day(7));
  const now = new Date(day(8) * 1000);
  const today = readStats(db, "Today", now);
  assert.equal(today.coordinates, 0);
  assert.ok(today.chart.every(bar => !bar.correct && !bar.missed));
  const week = readStats(db, "7 days", now);
  assert.deepEqual(week.chart.map(bar => bar.correct), [0, 0, 0, 0, 0, 10, 0]);
  assert.deepEqual(week.chart.map(bar => bar.missed), [0, 0, 0, 0, 0, 3, 0]);
  const all = readStats(db, "All time", now);
  assert.equal(all.coordinates, 21);
  assert.deepEqual(all.chart.map(bar => bar.correct), [7, 0, 0, 0, 0, 0, 10, 0]);
  assert.deepEqual(all.chart.map(bar => bar.missed), [1, 0, 0, 0, 0, 0, 3, 0]);
});
