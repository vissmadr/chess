import assert from "node:assert/strict";
import { test } from "node:test";

import { chooseReply, createSearchRequest } from "../src/engines/builtin/search.ts";
import { searchWorker } from "../src/engines/search-worker.ts";
import { startUci } from "../src/engines/uci.ts";
import { startingFen } from "../src/rules/fen.ts";
import { applyMove, createGame, drawClaim, toFen } from "../src/rules/index.ts";
import { play, uci } from "./fixtures.mjs";

const easy = { depth: 3, milliseconds: 250, quiescenceDepth: 3, variation: 0 };
const beginner = { depth: 1, milliseconds: 100, quiescenceDepth: 0, variation: 75 };

test("each built-in difficulty finds mate in one and leaves the input game intact", () => {
  const game = play(createGame(), "f2f3", "e7e5", "g2g4");
  for (const limits of [beginner, easy]) {
    const reply = chooseReply({ game, limits });
    assert.equal(uci(reply.move), "d8h4");
    assert.equal(applyMove(game, reply.move).result, "Checkmate");
  }
  assert.equal(game.result, null);
});

test("the built-in engine can claim a draw in a lost position", () => {
  const game = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 100 51");
  assert.deepEqual(chooseReply({ game, limits: easy }), { claim: true });
});

test("the built-in engine avoids giving the opponent an intended fifty-move claim", () => {
  const game = createGame("7k/8/8/2Q5/8/8/2P5/2K5 w - - 98 50");
  assert.ok(drawClaim(play(game, "c5g1")).intended);
  const reply = chooseReply({ game, limits: easy });
  assert.ok(reply.move);
  const next = applyMove(game, reply.move);
  assert.ok(next);
  assert.equal(next.position.halfmoves, 0);
});

test("the built-in engine converts queen and rook endgames against a lone king", () => {
  for (const piece of ["Q", "R"]) {
    let game = createGame(`8/8/8/3k4/8/3K4/8/${piece}7 w - - 0 1`);
    for (let ply = 0; ply < 60 && !game.result; ply++) {
      const { move } = chooseReply({ game, limits: easy });
      assert.ok(move);
      game = applyMove(game, move);
      assert.ok(game);
    }
    assert.equal(game.result, "Checkmate", `Endgame with ${piece}`);
    assert.equal(game.position.turn, "black");
  }
});

test("built-in worker requests preserve relevant repetition history", () => {
  const cycle = ["g8f6", "g1f3", "f6g8", "f3g1"];
  const game = play(createGame(), "e2e4", ...cycle, ...cycle.slice(0, 3));
  const request = structuredClone(createSearchRequest(game, easy));
  let first = request.game;
  while (first.previous) first = first.previous;
  assert.equal(uci(first.lastMove), "e2e4");
  let originalStart = game;
  while (originalStart.previous) originalStart = originalStart.previous;
  assert.equal(toFen(originalStart.position), startingFen);
  assert.deepEqual(drawClaim(request.game), drawClaim(game));
  const next = applyMove(request.game, drawClaim(request.game).intended);
  assert.equal(next.claim, "Threefold repetition");
});

function uciSession(game, options = { "Skill Level": 8 }) {
  const commands = [];
  const read = startUci(game, { options, milliseconds: 500 }, command => commands.push(command));
  return { commands, read };
}

test("Stockfish waits for readiness and accepts only legal UCI promotions", () => {
  const game = createGame("7k/P7/8/8/8/8/8/4K3 w - - 0 1");
  const { commands, read } = uciSession(game);
  read("readyok");
  assert.equal(read("bestmove a7a8n"), undefined);
  assert.deepEqual(commands, ["uci"]);
  read("uciok");
  read("uciok");
  assert.deepEqual(commands, ["uci", "setoption name Skill Level value 8", "isready"]);
  read("readyok");
  assert.deepEqual(commands.slice(-2), ["position fen " + toFen(game.position), "go movetime 500"]);
  assert.throws(() => read("bestmove a7a8"), /Illegal UCI move/);
  assert.equal(uci(read("bestmove a7a8n ponder h8g7").move), "a7a8n");
});

test("Lozza receives its own options and reports scores without a multipv field", () => {
  const game = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 100 51");
  const { commands, read } = uciSession(game, { Hash: 4 });
  read("uciok ");
  assert.deepEqual(commands, ["uci", "setoption name Hash value 4", "isready"]);
  read("readyok ");
  read("info depth 1 seldepth 1 score cp -900 nodes 8 time 3 pv h8g8 ");
  assert.deepEqual(read("bestmove h8g8 "), { claim: true });
});

test("UCI engines get reversible history with a supported fullmove number", () => {
  const start = play(createGame(startingFen.replace(/1$/, "99999999999999999999")), "e2e4", "e7e5");
  const game = play(start, "g1f3", "b8c6");
  const { commands, read } = uciSession(game);
  read("uciok");
  read("readyok");
  const fen = "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 1";
  assert.equal(commands.at(-2), `position fen ${fen} moves g1f3 b8c6`);
  assert.equal(toFen(start.position).split(" ")[3], "e6");
  assert.equal(game.position.fullmove, 100000000000000000001n);
});

test("UCI positions retain en passant only when the capture is legal", () => {
  for (const [rank, target] of [["5pPK", "f6"], ["r4pPK", "-"]]) {
    const game = createGame(`7k/8/8/${rank}/8/8/8/8 w - f6 0 1`);
    const { commands, read } = uciSession(game);
    read("uciok");
    read("readyok");
    assert.equal(commands.at(-2), `position fen 7k/8/8/${rank}/8/8/8/8 w - ${target} 0 1`);
  }
});

test("UCI engines consider the primary score when deciding whether to claim a draw", () => {
  const game = createGame("7k/8/8/8/8/8/8/R3K3 w - - 99 1");
  for (const [score, canClaim] of [["cp -200", true], ["cp 0", true], ["mate 1", false], ["cp -10 lowerbound", false]]) {
    const { read } = uciSession(game);
    read("uciok");
    read("readyok");
    read("info depth 5 multipv 1 score " + score);
    read("info depth 5 multipv 2 score cp -300");
    read("info string previous score cp 999");
    assert.equal("claim" in read("bestmove a1a2"), canClaim);
  }
});

test("Lozza aspiration bounds update the score used for draw claims", () => {
  const game = createGame("7k/8/8/8/8/8/8/R3K3 w - - 99 1");
  for (const [exact, bound, canClaim] of [[-5, "lowerbound 5", false], [5, "upperbound -5", true]]) {
    const { read } = uciSession(game, { Hash: 4 });
    read("uciok");
    read("readyok");
    read("info depth 5 score cp " + exact);
    read(`info depth 6 seldepth 8 score ${bound} nodes 500 time 12 hashfull 1 pv a1a2`);
    assert.equal("claim" in read("bestmove a1a2"), canClaim);
  }
});

function fakeWorker() {
  return {
    onmessage: null,
    onerror: null,
    onmessageerror: null,
    commands: [],
    terminations: 0,
    postMessage(data) { this.commands.push(data); },
    terminate() { this.terminations++; },
  };
}

test("a worker terminates on success, malformed replies, or cancellation", async () => {
  const game = createGame();
  const controller = new AbortController();
  const start = send => startUci(game, { options: { "Skill Level": 0 }, milliseconds: 300 }, send);

  const worker = fakeWorker();
  const complete = searchWorker(() => worker, controller.signal, start);
  worker.onmessage({ data: "uciok" });
  worker.onmessage({ data: "readyok" });
  worker.onmessage({ data: "bestmove e2e4" });
  assert.equal(uci((await complete).move), "e2e4");
  assert.equal(worker.terminations, 1);
  assert.equal(worker.onmessage, null);

  const malformed = fakeWorker();
  const badReply = searchWorker(() => malformed, controller.signal, start);
  malformed.onmessage({ data: null });
  await assert.rejects(badReply, /Expected a UCI message/);
  assert.equal(malformed.terminations, 1);

  const cancelled = fakeWorker();
  const pending = searchWorker(() => cancelled, controller.signal, start);
  controller.abort();
  await assert.rejects(pending, { name: "AbortError" });
  assert.equal(cancelled.terminations, 1);
  assert.equal(cancelled.onmessage, null);
  await assert.rejects(searchWorker(() => assert.fail("Worker started after cancellation"), controller.signal, start), {
    name: "AbortError",
  });
});
