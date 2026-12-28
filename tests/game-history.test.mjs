import assert from "node:assert/strict";
import { test } from "node:test";

import { createGame } from "../src/rules/index.ts";
import { canMakeMain, changeVariation } from "../src/ui/game-history.ts";
import { play } from "./fixtures.mjs";

const start = createGame();
const white = play(start, "e2e4");
const main = { line: [start, white, play(white, "e7e5")], cursor: 1, session: { kind: "puzzle" } };

function variation() {
  const branch = changeVariation(main, "Toggle variation");
  const reply = play(white, "c7c5");
  return { ...branch, line: [start, white, reply, play(reply, "g1f3")], cursor: 3 };
}

test("trying a variation shares snapshots and isolates the training session", () => {
  const branch = changeVariation(main, "Toggle variation");
  assert.equal(branch.line, main.line);
  assert.equal(branch.cursor, main.cursor);
  assert.equal(branch.session, undefined);
  assert.equal(canMakeMain(branch), false);
  assert.equal(changeVariation(branch, "Make main line"), branch);
  assert.deepEqual(changeVariation({ ...branch, cursor: 0 }, "Toggle variation"), main);
  const restored = changeVariation(variation(), "Discard variation");
  assert.equal(restored.line, main.line);
  assert.equal(restored.session, main.session);
  assert.equal(restored.cursor, main.cursor);
});

test("switching keeps separate cursors and discarding from main leaves it in place", () => {
  const branch = variation();
  const parked = { ...changeVariation(branch, "Toggle variation"), cursor: 2 };
  assert.equal(parked.line, main.line);
  assert.equal(changeVariation(parked, "Make main line"), parked);
  const resumed = changeVariation(parked, "Toggle variation");
  assert.equal(resumed.line, branch.line);
  assert.equal(resumed.cursor, 3);
  assert.deepEqual(changeVariation(resumed, "Discard variation"), { ...main, cursor: 2 });
  assert.deepEqual(changeVariation(parked, "Discard variation"), { ...main, cursor: 2 });
});

test("making a variation main keeps its entire continuation and displayed cursor", () => {
  const branch = { ...variation(), cursor: 2 };
  assert.equal(canMakeMain(branch), true);
  const promoted = changeVariation(branch, "Make main line");
  assert.equal(promoted.line, branch.line);
  assert.deepEqual(promoted, { line: branch.line, cursor: 2 });
  assert.equal(changeVariation(promoted, "Discard variation"), promoted);
});
