import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { drills } from "../src/endgames/catalog.ts";
import { drillExample, drillResult, variantCount } from "../src/endgames/drills.ts";
import { probe, tablebaseReply } from "../src/endgames/tablebase.ts";
import { createGame, lastMoveText, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

const signal = new AbortController().signal;
const local = "/three-piece.bin.gz";

function offline(t) {
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(url, local);
    return new Response(readFileSync(new URL("../public" + local, import.meta.url)));
  });
  return game => probe(game, local, signal);
}

test("sixth-rank opposition wins even against Ke8, but immediate promotion gives up the win", async t => {
  const lookup = offline(t);
  const drill = drills.find(item => item.name === "Winning King and Pawn");
  const selection = { drill, index: 1, variant: 0 };
  const line = drillExample(selection);
  assert.equal(line[0].key, "4k3/8/4K3/4P3/8/8/8/8 w - -");
  assert.deepEqual(line.slice(1).map(lastMoveText), ["Kf6", "Kf8", "e6", "Ke8", "e7", "Kd7", "Kf7", "Kd6", "e8=Q"]);
  for (const move of ["e6d6", "e6f6"]) assert.equal((await lookup(play(line[0], move))).outcome, "loss");
  for (const move of ["e6d5", "e6f5"]) assert.equal((await lookup(play(line[0], move))).outcome, "draw");
  assert.equal(lastMoveText((await lookup(line[3])).next), "Ke8");
  const premature = play(line[6], "e7e8q");
  assert.equal(drillResult(selection, premature), undefined);
  const reply = await lookup(premature);
  assert.equal(reply.outcome, "draw");
  assert.equal(lastMoveText(reply.next), "Kxe8");
  assert.equal(drillResult(selection, reply.next), "Try again");
  assert.equal(drillResult(selection, line.at(-1)), "Complete");
});

test("the offline table preserves every three-piece example result in all variants", async t => {
  const lookup = offline(t);
  let count = 0;
  for (const drill of drills) {
    for (const [index, position] of drill.positions.entries()) {
      for (let variant = 0; variant < variantCount(position.placement); variant++) {
        for (const game of drillExample({ drill, index, variant })) {
          if (game.result || game.position.squares.flat().filter(Boolean).length !== 3) continue;
          const expected = position.goal === "Draw or win" ? "draw" : game.position.turn === "white" ? "win" : "loss";
          const reply = await lookup(game);
          assert.equal(reply.outcome, expected, game.key);
          assert.ok((reply.next.beforeClaim ?? reply.next.previous) === game);
          count++;
        }
      }
    }
  }
  assert.ok(count > 500);
});

test("online positions use the tablebase perspective, longest losing defense and legal moves", () => {
  const position = createGame("5k2/8/4PK2/8/8/8/8/8 b - - 0 2");
  const moves = [
    { uci: "f8g8", category: "win", dtm: 5 },
    { uci: "f8e8", category: "win", dtm: 19 },
  ];
  assert.equal(uci(tablebaseReply(position, { category: "loss", moves }).next.lastMove), "f8e8");
  assert.throws(() => tablebaseReply(position, { category: "unknown", moves }), /Uncertain/);
  assert.throws(() => tablebaseReply(position, { category: "win", moves }), /No proven/);
  assert.throws(() => tablebaseReply(position, { category: "loss", moves: [
    { uci: "f8e1", category: "win" },
  ] }), /Illegal/);
});

test("a drawing reply is preferred to a loss and a winning reply to a draw", () => {
  const game = createGame("4k3/8/4K3/4P3/8/8/8/8 w - - 0 1");
  const data = { category: "win", moves: [
    { uci: "e6d5", category: "draw" }, { uci: "e6d6", category: "loss" },
  ] };
  assert.equal(lastMoveText(tablebaseReply(game, data).next), "Kd6");
  const defend = createGame("8/8/8/4p3/4k3/8/8/4K3 w - - 0 1");
  const draw = { category: "draw", moves: [
    { uci: "e1f1", category: "win" }, { uci: "e1e2", category: "draw" },
  ] };
  assert.equal(lastMoveText(tablebaseReply(defend, draw).next), "Ke2");
});

test("a failed probe never falls back to playing an unverified move", async t => {
  const game = createGame("8/8/8/3k4/8/8/6K1/RR6 b - - 8 5");
  t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://tablebase.lichess.ovh/standard?fen=8/8/8/3k4/8/8/6K1/RR6_b_-_-_8_1");
    assert.equal(options.signal, signal);
    return new Response(null, { status: 429 });
  });
  await assert.rejects(probe(game, local, signal), /429/);
});
