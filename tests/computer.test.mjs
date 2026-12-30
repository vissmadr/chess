import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { applyUciMove, createGame } from "../src/rules/index.ts";

// Solid's server build skips the effect that starts and cancels searches.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "solid-js") return next(specifier, { ...context, conditions: [...context.conditions, "browser"] });
    return next(specifier, context);
  },
});
const { createRoot, createSignal } = await import("solid-js");
const { createComputer } = await import("../src/ui/computer.ts");
hooks.deregister();

test("bots can be assigned while paused and resume on the current position", async t => {
  const start = createGame();
  const e4 = applyUciMove(start, "e2e4");
  const [game, setGame] = createSignal(start);
  const [enabled, setEnabled] = createSignal(false);
  const searches = [];
  function search(position, signal) {
    searches.push({ position, signal });
    return Promise.resolve({ move: position.moves[0] });
  }
  const computer = createRoot(dispose => {
    t.after(dispose);
    return createComputer(() => search, game, () => true, enabled, setGame);
  });

  computer.toggleSide("white");
  assert.equal(computer.automatic().white, true);
  assert.equal(searches.length, 0);
  setEnabled(true);
  assert.equal(searches.length, 1);
  computer.cancelRequest();
  setEnabled(false);
  assert.equal(searches[0].signal.aborted, true);
  assert.equal(computer.automatic().white, true);
  await Promise.resolve();
  assert.equal(game(), start);

  setGame(e4);
  computer.toggleSide("white");
  computer.toggleSide("black");
  assert.equal(searches.length, 1);
  setEnabled(true);
  assert.equal(searches.length, 2);
  assert.equal(searches[1].position, e4);
  await Promise.resolve();
  assert.equal(game().previous, e4);
  assert.deepEqual(computer.automatic(), { white: false, black: true });
});

test("review keeps the bot assigned and ignores a canceled reply even after returning", async t => {
  const start = createGame();
  const e4 = applyUciMove(start, "e2e4");
  const d4 = applyUciMove(start, "d2d4");
  const [game, setGame] = createSignal(e4);
  const [atEnd, setAtEnd] = createSignal(true);
  const searches = [];
  const replies = [];
  function search(position, signal) {
    return new Promise(resolve => searches.push({ position, signal, resolve }));
  }
  const computer = createRoot(dispose => {
    t.after(dispose);
    return createComputer(() => search, game, atEnd, () => true, next => replies.push(next));
  });

  computer.toggleSide("black");
  assert.equal(searches.length, 1);
  setAtEnd(false);
  assert.equal(searches[0].signal.aborted, true);
  assert.equal(computer.automatic().black, true);
  assert.equal(searches.length, 1);

  setAtEnd(true);
  assert.equal(searches.length, 2);
  searches[0].resolve({ move: e4.moves[0] });
  await Promise.resolve();
  assert.equal(replies.length, 0);

  setAtEnd(false);
  setGame(start);
  setGame(d4);
  assert.equal(searches.length, 2);
  setAtEnd(true);
  assert.equal(searches.length, 3);
  assert.equal(searches[2].position, d4);
  searches[2].resolve({ move: d4.moves[0] });
  await Promise.resolve();
  assert.equal(replies.length, 1);
  assert.equal(replies[0].previous, d4);
});

test("one best move leaves assignments alone and cancels stale or duplicate requests", async t => {
  const start = createGame();
  const e4 = applyUciMove(start, "e2e4");
  const [game, setGame] = createSignal(start);
  const [enabled, setEnabled] = createSignal(true);
  const searches = [];
  const replies = [];
  const computer = createRoot(dispose => {
    t.after(dispose);
    return createComputer(() => assert.fail(), game, () => true, enabled, next => replies.push(next));
  });
  function search(position, signal) {
    return new Promise(resolve => searches.push({ position, signal, resolve }));
  }

  const first = computer.playOnce(search);
  await computer.playOnce(search);
  assert.equal(searches.length, 1);
  setGame(e4);
  setGame(start);
  assert.equal(searches[0].signal.aborted, true);
  searches[0].resolve({ next: e4 });
  await first;
  assert.deepEqual(replies, []);

  const second = computer.playOnce(search);
  setEnabled(false);
  assert.equal(searches[1].signal.aborted, true);
  searches[1].resolve({ next: e4 });
  await second;
  await computer.playOnce(search);
  assert.equal(searches.length, 2);
  setEnabled(true);
  const third = computer.playOnce(search);
  searches[2].resolve({ next: e4 });
  await third;
  assert.deepEqual(replies, [e4]);
  assert.deepEqual(computer.automatic(), { white: false, black: false });
});
