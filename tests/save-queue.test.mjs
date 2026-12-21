import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { test } from "node:test";

import { defaults } from "../src/puzzles.ts";
import { createProgress } from "../src/ui/progress.ts";
import { starterPuzzles } from "../src/ui/puzzles/starter-puzzles.ts";
import { clean } from "./progress-fixtures.mjs";

test("failed writes retry in order and bookmark saves alone do not refresh Stats", async t => {
  const progress = createProgress({ name: "Player", bookmark: null });
  const result = clean(starterPuzzles[0].id);
  const bookmark = {
    filters: defaults, puzzles: starterPuzzles, cursor: null,
    attempt: { id: result.id, hinted: false, mistaken: false, elapsedMs: 0 },
  };
  const writes = [];
  t.mock.method(console, "error", () => {});
  t.mock.method(globalThis, "fetch", async (url, options) => {
    writes.push([url, JSON.parse(options.body)]);
    return new Response(null, { status: writes.length === 2 ? 503 : 204 });
  });

  progress.save(bookmark);
  await setImmediate();
  assert.equal(progress.synced(), true);
  assert.equal(progress.revision(), 0);

  progress.save(bookmark);
  progress.save(result);
  assert.equal(progress.synced(), false);
  await setImmediate();
  assert.equal(progress.unsaved(), true);
  assert.equal(writes.length, 2);

  await progress.flush();
  assert.equal(progress.synced(), true);
  assert.equal(progress.unsaved(), false);
  assert.equal(progress.revision(), 1);
  assert.deepEqual(writes, [
    ["/api/progress/bookmark", bookmark],
    ["/api/progress/bookmark", bookmark],
    ["/api/progress/bookmark", bookmark],
    ["/api/progress", result],
  ]);
});

test("changing profiles stops the old tab's queue even if more results arrive", async t => {
  const progress = createProgress({ name: "Player", bookmark: null });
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
