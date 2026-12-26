import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Script } from "node:vm";

import { createEvaluation, startEvaluation, startPlay } from "../src/engines/search.ts";
import { createEngines } from "../src/engines/presets.ts";
import { searchWorker } from "../src/engines/search-worker.ts";
import { applyMove, createGame, drawClaim, toFen, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

const easy = { milliseconds: 150, variation: { chance: 0.55, lines: 8, maxLossCp: 500 } };

function uciSession(game, difficulty = { milliseconds: 500 }, random = Math.random) {
  const commands = [];
  const read = startPlay(game, difficulty, command => commands.push(command), random);
  return { commands, read };
}

test("the computer defaults to Normal", () => {
  const { presets, defaultIndex } = createEngines("/chess/")[0].configure(500);
  assert.deepEqual(presets.map(preset => preset.label), ["Beginner", "Easy", "Normal", "Hard", "Expert", "Master"]);
  assert.equal(presets[defaultIndex].label, "Normal");
});

const lozza = new Script(readFileSync("public/lozza/lozza12_256.js", "utf8"));

function search(game, difficulty) {
  const { commands, read } = uciSession(game, difficulty, () => 0);
  read("uciok");
  read("readyok");
  let reply;
  lozza.runInNewContext({
    lozzaShell: { argv: commands },
    console: { log(line) { reply = read(line) ?? reply; } },
    performance, atob, setImmediate,
  });
  assert.ok(reply);
  return reply;
}

test("evaluation requests three lines and normalizes Black scores for White", () => {
  const commands = [];
  const game = play(createGame(), "f2f3", "e7e5", "g2g4");
  const read = startEvaluation(game, 750, command => commands.push(command));
  read("uciok");
  read("readyok");
  assert.ok(commands.includes("setoption name MultiPV value 3"));
  assert.equal(commands.at(-1), "go movetime 750");
  read("info depth 1 multipv 1 score cp -8 pv b8c6");
  read("info depth 2 multipv 1 score mate 1 pv d8h4");
  read("info depth 2 multipv 2 score cp 240 pv h7h5");
  read("info depth 2 multipv 3 score cp 240 pv h7h5");
  const lines = read("bestmove d8h4");
  assert.deepEqual(lines.map(line => [uci(line.move), line.score, line.mate]), [
    ["d8h4", -1, true], ["h7h5", -240, false],
  ]);
  assert.equal(game.result, null);
});

test("evaluation rejects missing or illegal variations", () => {
  const commands = [];
  const game = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 0 1");
  const read = startEvaluation(game, 750, command => commands.push(command));
  read("uciok");
  read("readyok");
  assert.ok(!commands.some(command => command.includes("MultiPV")));
  assert.throws(() => read("bestmove h8g8"), /Missing evaluation/);
  read("info depth 1 score cp -722 pv h8g8");
  assert.deepEqual(read("bestmove h8g8"), [{ move: game.moves[0], score: 722, mate: false }]);
  read("info depth 1 multipv 2 score cp -800 pv h8g7");
  assert.throws(() => read("bestmove h8g8"), /Illegal UCI move/);
});

test("evaluation omits stale lower ranks when a partial search contradicts the best move", () => {
  const game = createGame();
  for (const [first, second] of [["cp 30", "cp 50"], ["cp 30", "mate 3"], ["mate 4", "mate 2"],
    ["mate -2", "cp -500"], ["mate -2", "mate -4"]]) {
    const read = startEvaluation(game, 750, () => {});
    read("uciok");
    read("readyok");
    read("info multipv 1 score " + first + " pv e2e4");
    read("info multipv 2 score " + second + " pv d2d4");
    assert.deepEqual(read("bestmove e2e4").map(line => uci(line.move)), ["e2e4"]);
  }
});

test("a gap closes the current report until a new principal line arrives", () => {
  const read = startEvaluation(createGame(), 750, () => {});
  read("uciok");
  read("readyok");
  read("info multipv 1 score cp 30 pv e2e4");
  read("info multipv 3 score cp 10 pv g1f3");
  read("info multipv 2 score cp 20 pv d2d4");
  assert.deepEqual(read("bestmove e2e4").map(line => uci(line.move)), ["e2e4"]);
  read("info multipv 1 score cp 32 pv e2e4");
  read("info multipv 2 score cp 21 pv d2d4");
  assert.deepEqual(read("bestmove e2e4").map(line => uci(line.move)), ["e2e4", "d2d4"]);
});

test("a forced defense uses the evaluation after the move, keeping the original move and White's perspective", async t => {
  const worker = fakeWorker();
  const original = globalThis.Worker;
  globalThis.Worker = function Worker(url) {
    assert.equal(url, "/chess/lozza/lozza12_256.js");
    return worker;
  };
  t.after(() => {
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });
  const { evaluate } = createEngines("/chess/")[0];
  const game = createGame("8/pR4p1/2p2N1k/4p2p/2B1Pn1N/1P6/P1P2PPP/3r2K1 w - - 0 2");
  const pending = evaluate(game, 2500, new AbortController().signal);
  worker.onmessage({ data: "uciok" });
  worker.onmessage({ data: "readyok" });
  assert.match(worker.commands.at(-2), / moves c4f1$/);
  assert.equal(worker.commands.at(-1), "go movetime 2500");
  worker.onmessage({ data: "info multipv 1 score mate 2 pv f4e2" });
  worker.onmessage({ data: "info multipv 2 score cp 100 pv f4h3" });
  worker.onmessage({ data: "bestmove f4e2" });
  assert.deepEqual(await pending, [{ move: game.moves[0], mate: true, score: -2 }]);
  const next = play(game, "c4f1");
  globalThis.Worker = function Worker() {
    throw new Error("New engine search");
  };
  const replies = await evaluate(next, 2500, new AbortController().signal);
  assert.deepEqual(replies.map(reply => [uci(reply.move), reply.score]), [["f4e2", -2], ["f4h3", -100]]);
  assert.ok(replies.every(reply => next.moves.includes(reply.move)));
  await assert.rejects(evaluate(next, 1000, new AbortController().signal), /New engine search/);
  assert.equal(worker.terminations, 1);
});

test("a forced move ending the game needs no engine search", async () => {
  const { evaluate } = createEngines("/chess/")[0];
  const game = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 149 1");
  const result = await evaluate(game, 2500, new AbortController().signal);
  assert.deepEqual(result, [{ move: game.moves[0], mate: false, score: 0, forcedDraw: true }]);
});

test("successive forced moves reuse one search and keep the mating side's move count", async () => {
  const game = createGame("6q1/8/4R2K/8/8/8/1Q5r/7k w - - 0 1");
  const first = play(game, "b2h2");
  const second = play(first, "h1h2");
  const worker = fakeWorker();
  const evaluate = createEvaluation(() => {
    assert.equal(worker.commands.length, 0, "repeated search");
    return worker;
  });
  const { signal } = new AbortController();
  const pending = evaluate(game, 500, signal);
  for (const data of ["uciok", "readyok", "info score mate 3 pv e6e7", "bestmove e6e7"]) {
    worker.onmessage({ data });
  }
  assert.deepEqual(await pending, [{ move: first.lastMove, score: 4, mate: true }]);
  assert.deepEqual(await evaluate(first, 500, signal), [{ move: second.lastMove, score: 3, mate: true }]);
  const [reply] = await evaluate(second, 500, signal);
  assert.ok(second.moves.includes(reply.move));
  assert.equal(uci(reply.move), "e6e7");
  assert.equal(reply.score, 3);
});

test("the bundled engine keeps mate in one even on a variation turn", () => {
  const game = play(createGame(), "f2f3", "e7e5", "g2g4");
  const reply = search(game, easy);
  assert.equal(uci(reply.move), "d8h4");
  assert.equal(applyMove(game, reply.move).result, "Checkmate");
  assert.equal(game.result, null);
});

test("Lozza avoids giving the opponent an intended fifty-move claim when a winning pawn move is available", () => {
  const game = createGame("7k/8/8/2Q5/8/8/2P5/2K5 w - - 98 50");
  assert.ok(drawClaim(play(game, "c5g1")).intended);
  const reply = search(game, easy);
  assert.equal(applyMove(game, reply.move).position.halfmoves, 0);
});

test("Stockfish keeps its own choice near the fifty-move limit", () => {
  const game = createGame("7k/8/8/2Q5/8/8/2P5/2K5 w - - 98 50");
  const { commands, read } = uciSession(game, { milliseconds: 500, skill: 0 });
  read("uciok");
  read("readyok");
  assert.ok(!commands.some(command => command.includes("MultiPV")));
  read("info score cp 950 pv c2c4");
  assert.equal(uci(read("bestmove c2c3").move), "c2c3");
});

test("a partial report keeps a winning clock reset unless the new score rules it out", () => {
  const game = createGame("7k/8/8/8/8/8/1P6/K7 w - - 98 50");
  for (const [move, score, expected] of [["a1b1", 90, "b2b3"], ["b2b3", 0, "a1a2"], ["b2b4", 80, "b2b4"]]) {
    const { read } = uciSession(game);
    read("uciok");
    read("readyok");
    read("info multipv 1 score cp 110 pv a1a2");
    read("info multipv 2 score cp 100 pv a1b1");
    read("info multipv 3 score cp 90 pv b2b3");
    read("info multipv 4 score cp 80 pv b2b4");
    read("info multipv 1 score cp 100 pv a1a2");
    read(`info multipv 2 score cp ${score} pv ${move}`);
    read("info multipv 3 score cp 0 pv a1a2");
    assert.equal(uci(read("bestmove a1a2").move), expected);
  }
});

test("mate in one takes precedence when Lozza scores a quiet move as a draw", () => {
  const game = createGame("2K5/k7/8/8/8/8/8/7Q w - - 99 51");
  assert.ok(drawClaim(game).intended);
  const { read } = uciSession(game);
  read("uciok");
  read("readyok");
  read("info depth 1 score cp 0 pv h1e4");
  const reply = read("bestmove h1e4");
  assert.equal(uci(reply.move), "h1b7");
  assert.equal(applyMove(game, reply.move).result, "Checkmate");
});

test("variation selects the requested rank from the latest report", () => {
  const rolls = [0.1, 0.25];
  const { commands, read } = uciSession(createGame(), easy, () => rolls.shift());
  read("uciok");
  read("readyok");
  assert.ok(commands.includes("setoption name MultiPV value 3"));
  assert.equal(commands.at(-1), "go movetime 150");
  read("info depth 1 multipv 3 score cp 20 pv c2c4");
  read("info depth 2 multipv 1 score cp 34 pv d2d4 g8f6");
  read("info depth 2 multipv 2 score cp 33 pv e2e4 g8f6");
  read("info depth 2 multipv 3 score cp 32 pv g1f3 g8f6");
  assert.equal(uci(read("bestmove d2d4").move), "g1f3");
});

test("an incomplete report or a forced loss cannot replace the best move", () => {
  for (const hasSecondLine of [false, true]) {
    const { read } = uciSession(createGame(), easy, () => 0);
    read("uciok");
    read("readyok");
    read("info depth 1 multipv 2 score cp 20 pv c2c4");
    read("info depth 2 multipv 1 score cp 34 pv d2d4");
    if (hasSecondLine) read("info depth 2 multipv 2 score mate -1 pv f2f3");
    assert.equal(uci(read("bestmove d2d4").move), "d2d4");
  }
});

test("a partial MultiPV iteration cannot reuse duplicate or out-of-order lines", () => {
  for (const [second, third] of [
    ["33 pv e2e4", "32 pv e2e4"],
    ["35 pv e2e4", "36 pv g1f3"],
    ["35 pv e2e4", "32 pv g1f3"],
  ]) {
    const rolls = [0.1, 0.25];
    const { read } = uciSession(createGame(), easy, () => rolls.shift());
    read("uciok");
    read("readyok");
    read("info depth 2 multipv 1 score cp 34 pv d2d4");
    read("info depth 2 multipv 2 score cp " + second);
    read("info depth 2 multipv 3 score cp " + third);
    assert.equal(uci(read("bestmove d2d4").move), "d2d4");
  }
});

test("variation stays off when the roll misses or the reply is forced", () => {
  const forced = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 100 51");
  assert.equal(forced.moves.length, 1);
  for (const game of [createGame(), forced]) {
    const { commands, read } = uciSession(game, easy, () => game === forced ? 0 : 0.9);
    read("uciok");
    assert.deepEqual(commands, ["uci", "setoption name Hash value 4", "isready"]);
  }
});

test("both the best move and the selected variation must be legal", () => {
  const { read } = uciSession(createGame(), easy, () => 0);
  read("uciok");
  read("readyok");
  read("info depth 1 multipv 1 score cp 40 pv e2e4");
  read("info depth 1 multipv 2 score cp 20 pv e2e5");
  assert.throws(() => read("bestmove e2e4"), /Illegal UCI move: e2e5/);
  assert.throws(() => read("bestmove e2e6"), /Illegal UCI move: e2e6/);
});

test("Lozza waits for readiness and accepts only legal UCI promotions", () => {
  const game = createGame("7k/P7/8/8/8/8/8/4K3 w - - 0 1");
  const { commands, read } = uciSession(game);
  read("readyok");
  assert.equal(read("bestmove a7a8n"), undefined);
  assert.deepEqual(commands, ["uci"]);
  read("uciok");
  read("uciok");
  assert.deepEqual(commands, ["uci", "setoption name Hash value 4", "isready"]);
  read("readyok");
  assert.deepEqual(commands.slice(-2), ["position fen " + toFen(game.position), "go movetime 500"]);
  assert.throws(() => read("bestmove a7a8"), /Illegal UCI move/);
  assert.equal(uci(read("bestmove a7a8n ponder h8g7").move), "a7a8n");
});

test("Lozza receives its own options and reports scores without a multipv field", () => {
  const game = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 100 51");
  const { commands, read } = uciSession(game);
  read("uciok ");
  assert.deepEqual(commands, ["uci", "setoption name Hash value 4", "isready"]);
  read("readyok ");
  read("info depth 1 seldepth 1 score cp -900 nodes 8 time 3 pv h8g8 ");
  assert.deepEqual(read("bestmove h8g8 "), { claim: true });
});

test("UCI engines get reversible history with a supported fullmove number", () => {
  const fenWithLargeCounter = toFen(createGame().position).replace(/1$/, "99999999999999999999");
  const start = play(createGame(fenWithLargeCounter), "e2e4", "e7e5");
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
    const { read } = uciSession(game);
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
  const start = send => startPlay(game, easy, send, () => 0.9);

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

test("Lozza keeps the same budget at every level and limits deliberate losses", async t => {
  const worker = fakeWorker();
  const original = globalThis.Worker;
  globalThis.Worker = function Worker() { return worker; };
  t.after(() => {
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });
  t.mock.method(Math, "random", () => 0);
  const { presets } = createEngines("/chess/")[0].configure(850);
  const game = createGame();
  for (const [index, preset] of presets.entries()) {
    const limit = [900, 500, 250, 120, 50, 0][index];
    for (const loss of [limit, limit + 1]) {
      worker.commands.length = 0;
      const pending = preset.search(game, new AbortController().signal);
      worker.onmessage({ data: "uciok" });
      worker.onmessage({ data: "readyok" });
      assert.equal(worker.commands.at(-1), "go movetime 850");
      assert.equal(worker.commands.includes("setoption name MultiPV value 2"), limit > 0);
      worker.onmessage({ data: "info multipv 1 score cp 20 pv e2e4" });
      worker.onmessage({ data: `info multipv 2 score cp ${20 - loss} pv d2d4` });
      worker.onmessage({ data: "bestmove e2e4" });
      const expected = limit > 0 && loss <= limit ? "d2d4" : "e2e4";
      assert.equal(uci((await pending).move), expected, preset.label);
    }
  }
});

test("Lozza uses the configured time without variation in Endgames and takes mate before a draw", async t => {
  const worker = fakeWorker();
  const original = globalThis.Worker;
  globalThis.Worker = function Worker(url) {
    assert.equal(url, "/chess/lozza/lozza12_256.js");
    return worker;
  };
  t.after(() => {
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });
  t.mock.method(Math, "random", () => assert.fail("Unexpected move variation"));
  const { endgameSearch } = createEngines("/chess/")[0].configure(350);
  const signal = new AbortController().signal;
  const pending = endgameSearch(createGame("4k3/8/4K3/4P3/8/8/8/8 w - - 0 1"), signal);
  worker.onmessage({ data: "uciok" });
  worker.onmessage({ data: "readyok" });
  assert.equal(worker.commands.at(-1), "go movetime 350");
  assert.ok(!worker.commands.some(command => /MultiPV|Skill Level/.test(command)));
  worker.onmessage({ data: "info depth 10 score cp 150 pv e6f6" });
  worker.onmessage({ data: "bestmove e6f6" });
  assert.equal(uci((await pending).next.lastMove), "e6f6");

  const mate = endgameSearch(createGame("2K5/k7/8/8/8/8/8/7Q w - - 99 51"), signal);
  worker.onmessage({ data: "uciok" });
  worker.onmessage({ data: "readyok" });
  worker.onmessage({ data: "info depth 1 score cp 0 pv h1e4" });
  worker.onmessage({ data: "bestmove h1e4" });
  assert.equal((await mate).next.result, "Checkmate");
});

test("Stockfish limits skill only in Play and always uses its top move in Endgames", async t => {
  const worker = fakeWorker();
  const original = globalThis.Worker;
  globalThis.Worker = function Worker(url) {
    assert.equal(url, "/chess/stockfish/worker.js#" +
      encodeURIComponent("https://example.org/chess/stockfish/stockfish-19-lite-single.wasm"));
    return worker;
  };
  Object.defineProperty(globalThis, "location", { configurable: true, value: { href: "https://example.org/" } });
  t.after(() => {
    delete globalThis.location;
    if (original) globalThis.Worker = original;
    else delete globalThis.Worker;
  });

  const engine = createEngines("/chess/")[1];
  const { presets } = engine.configure(850);
  const game = createGame();
  const signal = new AbortController().signal;
  for (const [index, search] of [...presets.map(preset => preset.search),
    () => engine.evaluate(game, 850, signal)].entries()) {
    worker.commands.length = 0;
    const pending = search(game, signal);
    worker.onmessage({ data: "uciok" });
    worker.onmessage({ data: "readyok" });
    const skill = [0, 2, 5, 9, 15, 20][index];
    assert.deepEqual(worker.commands.filter(command => command.includes("Skill Level")),
      skill === undefined ? [] : ["setoption name Skill Level value " + skill]);
    assert.equal(worker.commands.at(-1), "go movetime 850");
    worker.onmessage({ data: "info depth 5 multipv 1 score cp 15 pv e2e4" });
    worker.onmessage({ data: "bestmove e2e4 ponder e7e5" });
    await pending;
  }

  const search = engine.configure(1350).endgameSearch;
  const ending = createGame("8/7P/8/3k4/8/8/6K1/R7 w - - 98 50");
  worker.commands.length = 0;
  const pending = search(ending, signal);
  worker.onmessage({ data: "uciok" });
  worker.onmessage({ data: "readyok" });
  assert.ok(worker.commands.includes("setoption name Skill Level value 20"));
  assert.ok(!worker.commands.some(command => command.includes("MultiPV")));
  assert.equal(worker.commands.at(-1), "go movetime 1350");
  worker.onmessage({ data: "info depth 5 multipv 1 score cp 500 pv h7h8q" });
  worker.onmessage({ data: "info depth 5 multipv 2 score cp 400 pv h7h8r" });
  worker.onmessage({ data: "bestmove h7h8q" });
  const promotion = await pending;
  assert.equal(uci(promotion.next.lastMove), "h7h8q");
  assert.equal(promotion.forcedLoss, false);

  const claim = search(createGame("8/8/8/3k4/8/8/6K1/RR6 b - - 99 50"), signal);
  worker.onmessage({ data: "uciok" });
  worker.onmessage({ data: "readyok" });
  worker.onmessage({ data: "info depth 5 score cp 0 pv d5e5" });
  worker.onmessage({ data: "bestmove d5e5" });
  assert.equal((await claim).next.result, "Fifty-move rule");

  const defend = createGame("3Q3k/8/8/8/8/8/6p1/K7 b - - 0 1");
  for (const [score, forcedLoss] of [["cp -900", false], ["cp 0 lowerbound", false], ["mate 3", false],
    ["mate 3 upperbound", false], ["mate -5 lowerbound", false], ["mate -5", true]]) {
    const reply = search(defend, signal);
    worker.onmessage({ data: "uciok" });
    worker.onmessage({ data: "readyok" });
    worker.onmessage({ data: "info depth 14 score " + score + " pv h8h7" });
    worker.onmessage({ data: "bestmove h8h7" });
    const result = await reply;
    assert.equal(result.forcedWin, score === "mate 3");
    assert.equal(result.forcedLoss, forcedLoss);
    assert.equal(result.scoreCp, score === "cp -900" ? -900 : undefined);
  }

  for (const move of ["h8h7", "h8g7"]) {
    const reply = search(defend, signal);
    worker.onmessage({ data: "uciok" });
    worker.onmessage({ data: "readyok" });
    worker.onmessage({ data: "info depth 14 score cp 600 pv h8h7" });
    worker.onmessage({ data: "info depth 15 score upperbound 580 pv " + move });
    worker.onmessage({ data: "bestmove " + move });
    assert.equal((await reply).scoreCp, move === "h8h7" ? 600 : undefined);
  }
});
