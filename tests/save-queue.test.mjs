import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";

import { createProgress } from "../src/ui/progress.ts";
import { clean } from "./progress-fixtures.mjs";

test("failed writes retry in order and refresh Stats after successful saves", async t => {
  const progress = createProgress({ name: "Player" });
  const first = clean("first");
  const second = clean("second");
  const result = clean("third");
  const writes = [];
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => {
    writes.push([url, JSON.parse(options.body)]);
    return new Response(null, { status: writes.length === 2 ? 503 : 204 });
  });

  progress.save(first);
  await setImmediate();
  assert.equal(progress.synced(), true);
  assert.equal(progress.revision(), 1);

  progress.save(second);
  progress.save(result);
  assert.equal(progress.synced(), false);
  await setImmediate();
  assert.equal(progress.unsaved(), true);
  assert.equal(writes.length, 2);

  await progress.flush();
  assert.equal(progress.synced(), true);
  assert.equal(progress.unsaved(), false);
  assert.equal(progress.revision(), 2);
  assert.deepEqual(writes, [
    ["/api/progress", first],
    ["/api/progress", second],
    ["/api/progress", second],
    ["/api/progress", result],
  ]);
});

test("changing profiles stops the old tab's queue even if more results arrive", async t => {
  const progress = createProgress({ name: "Player" });
  t.mock.method(console, "error", () => {});
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 412 }));
  progress.save(clean());
  await setImmediate();
  assert.equal(progress.stale(), true);
  progress.save(clean());
  await progress.flush();
  assert.equal(request.mock.callCount(), 1);
  assert.equal(progress.synced(), false);
});

test("rapid tab changes save the latest selection without refreshing Stats", async t => {
  const progress = createProgress({ name: "Player" });
  const writes = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    writes.push(JSON.parse(options.body));
    return new Response(null, { status: 204 });
  });
  progress.saveTab("Editor");
  progress.saveTab("Puzzles");
  progress.saveTab("Programs");
  await setImmediate();
  assert.deepEqual(writes, ["Editor", "Programs"]);
  assert.equal(progress.revision(), 0);
  assert.equal(progress.synced(), true);
});

test("a profile change detected elsewhere stops an in-flight queue after the current write", async t => {
  const progress = createProgress({ name: "Player" });
  const request = t.mock.method(globalThis, "fetch", async () => new Response(null, { status: 204 }));
  progress.save(clean());
  progress.saveTab("Puzzles");
  progress.setStale(true);
  await setImmediate();
  assert.equal(request.mock.callCount(), 1);
  assert.equal(progress.synced(), false);
});

test("a new tab supersedes a failed tab save", async t => {
  const progress = createProgress({ name: "Player" });
  const writes = [];
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => {
    writes.push(JSON.parse(options.body));
    return new Response(null, { status: writes.length === 1 ? 503 : 204 });
  });
  progress.saveTab("Editor");
  await setImmediate();
  assert.equal(progress.unsaved(), true);
  progress.saveTab("Programs");
  await setImmediate();
  assert.deepEqual(writes, ["Editor", "Programs"]);
  assert.equal(progress.synced(), true);
});
