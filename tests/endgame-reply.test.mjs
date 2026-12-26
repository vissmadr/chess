import assert from "node:assert/strict";
import { test } from "node:test";

import { drills } from "../src/endgames/catalog.ts";
import { drillGame } from "../src/endgames/drills.ts";
import { drillReply } from "../src/endgames/reply.ts";
import { createGame } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

function session(name, index = 0) {
  const drill = drills.find(item => item.name === name);
  assert.ok(drill);
  return { drill, index, variant: 0 };
}

const win = session("Winning King and Pawn", 1);
const draw = session("Drawn King and Pawn");

async function assess(selection, board, reply, alternative) {
  const controller = new AbortController();
  const search = async (position, signal) => {
    assert.equal(signal, controller.signal);
    const line = position === board ? reply : alternative;
    assert.ok(line, "Unexpected confirmation search");
    assert.equal(line.next.previous, position);
    return line;
  };
  const outcome = await drillReply(selection, board, search, controller.signal);
  if (!("board" in outcome)) return outcome;
  assert.equal(outcome.board, board);
  if (outcome.result === "Try again") assert.equal(outcome.reply, reply.next);
  else assert.ok(!("reply" in outcome));
  return outcome.result;
}

test("losing the opposition keeps Black's reply even after checking White's alternative", async () => {
  const start = drillGame(win);
  const mistake = play(start, "e6f5");
  const reply = { next: play(mistake, "e8f7"), scoreCp: 0 };
  const best = play(start, "e6f6");
  assert.equal(await assess(win, mistake, reply, { next: best, scoreCp: 630 }), "Try again");
  assert.equal(await assess(win, mistake, reply, { next: best, forcedWin: true }), "Try again");
  assert.equal(await assess(win, mistake, reply, { next: best, scoreCp: 50 }), reply.next);
  assert.equal(await assess(win, mistake, reply, { next: mistake, scoreCp: 600 }), reply.next);
  assert.equal(await assess(win, mistake, { next: reply.next }), reply.next);
  const defense = play(best, "e8f8");
  assert.equal(await assess(win, best, { next: defense, scoreCp: -630 }), defense);
});

test("a draw goal tolerates equality but fails when a different move would have held", async () => {
  const start = drillGame(draw);
  const mistake = play(start, "e1d1");
  const next = play(mistake, "e4d3");
  const best = play(start, "e1e2");
  assert.equal(await assess(draw, mistake, { next, scoreCp: 620 }, { next: best, scoreCp: 0 }), "Try again");
  assert.equal(await assess(draw, mistake, { next, scoreCp: 620 }, { next: best, scoreCp: -550 }), next);
  assert.equal(await assess(draw, mistake, { next, forcedWin: true }), "Try again");
  const defense = play(best, "e4f4");
  assert.equal(await assess(draw, best, { next: defense, scoreCp: 0 }), defense);
  const bishop = session("Bishop", 1);
  const corner = play(drillGame(bishop), "b1a1");
  const waiting = play(corner, "c3b3");
  assert.equal(await assess(bishop, corner, { next: waiting, scoreCp: 181 }), waiting);
});

test("a miss retains the decisive capture or promotion for display after the flash", async () => {
  const rook = session("Rook Mate");
  const hanging = play(createGame("3k4/R7/8/8/8/8/8/7K w - - 0 1"), "a7d7");
  const capture = play(hanging, "d8d7");
  assert.equal(await assess(rook, hanging, { next: capture }), "Try again");
  assert.equal(await assess(draw, hanging, { next: capture }), capture);

  const lost = play(createGame("8/8/8/8/8/2bk4/pK6/8 w - - 0 8"), "b2c1");
  assert.equal(await assess(draw, lost, { next: play(lost, "a2a1q"), scoreCp: 0 }), "Try again");
  const safe = createGame("8/8/8/8/8/4k3/pK6/8 b - - 0 8");
  const queen = play(safe, "a2a1q");
  assert.equal(await assess(draw, safe, { next: queen, scoreCp: 0 }), queen);
});

test("the eighth defense and a winning promotion can still finish early", async () => {
  const board = createGame("8/8/8/4p3/4k3/8/8/4K3 b - - 0 8");
  assert.equal(await assess(draw, board, { next: play(board, "e4f4"), scoreCp: 0 }), "Complete");
  const race = session("Intermediate Wins");
  const promotion = play(drillGame(race), "d6d7", "g3g2", "d7d8q");
  const next = play(promotion, "h8h7");
  assert.equal(await assess(race, promotion, { next, forcedLoss: true }), "Complete");
});

test("the verified start can supply a missing baseline but later moves need confirmation", async () => {
  const start = drillGame(win);
  const mistake = play(start, "e6f5");
  const reply = { next: play(mistake, "e8f7"), scoreCp: 0 };
  assert.equal(await assess(win, mistake, reply, { next: play(start, "e6f6") }), "Try again");

  const later = play(start, "e6f6", "e8f8");
  const retreat = play(later, "f6f5");
  const next = play(retreat, "f8e7");
  const best = play(later, "e5e6");
  assert.equal(await assess(win, retreat, { next, scoreCp: 0 }, { next: best }), next);
  assert.equal(await assess(win, retreat, { next, scoreCp: 0 }, { next: best, scoreCp: 620 }), "Try again");
});

test("canceling a reply prevents a follow-up search", async () => {
  const board = play(drillGame(draw), "e1d1");
  const controller = new AbortController();
  const search = async position => {
    assert.equal(position, board);
    controller.abort();
    return { next: play(board, "e4d3"), scoreCp: 600 };
  };
  await assert.rejects(drillReply(draw, board, search, controller.signal), { name: "AbortError" });
});
