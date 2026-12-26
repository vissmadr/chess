import { createEffect, createMemo, createSignal, onCleanup, untrack } from "solid-js";
import type { EndgameSearch, EngineSearch } from "../engines/types.ts";
import { applyMove, claimDraw } from "../rules/index.ts";
import type { Color, Game } from "../rules/index.ts";

const selfPlayPauseMs = 1000;

export function createComputer(
  playSearch: () => EngineSearch,
  game: () => Game,
  atEnd: () => boolean,
  canToggle: () => boolean,
  canPlayOnce: () => boolean,
  record: (next: Game) => void,
) {
  const [automatic, setAutomatic] = createSignal({ white: false, black: false });
  const [failed, setFailed] = createSignal(false);
  const searching = createMemo(() => atEnd() && canToggle() && automatic()[game().position.turn]);

  let pending: AbortController | undefined;

  function cancelMove() {
    pending?.abort();
    pending = undefined;
  }

  createEffect(() => {
    game();
    if (canPlayOnce() && !searching()) onCleanup(cancelMove);
  });

  async function playOnce(search: EndgameSearch) {
    if (pending || searching() || !canPlayOnce()) return;
    const current = game();
    const controller = new AbortController();
    pending = controller;
    setFailed(false);
    try {
      const { next } = await search(current, controller.signal);
      if (!controller.signal.aborted && game() === current) record(next);
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error("Chess computer failed.", error);
      setFailed(true);
    } finally {
      if (pending === controller) pending = undefined;
    }
  }

  function stop() {
    cancelMove();
    setAutomatic({ white: false, black: false });
    setFailed(false);
  }

  function toggleSide(color: Color) {
    if (!canToggle()) return;
    setFailed(false);
    setAutomatic(sides => ({ ...sides, [color]: !sides[color] }));
  }

  async function playTurn(current: Game, search: EngineSearch, signal: AbortSignal) {
    let next: Game | null;
    try {
      const reply = await search(current, signal);
      if (signal.aborted || game() !== current) return;
      next = "claim" in reply ? claimDraw(current) : applyMove(current, reply.move);
      if (!next) throw new Error("The computer returned an illegal reply.");
    } catch (error) {
      if (signal.aborted || game() !== current) return;
      console.error("Chess computer failed.", error);
      stop();
      setFailed(true);
      return;
    }
    record(next);
  }

  createEffect(() => {
    if (!searching()) return;
    const current = game();
    const search = playSearch();
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const start = () => playTurn(current, search, controller.signal);
    // Pace self-play without restarting a turn when the other side is toggled.
    const sides = untrack(automatic);
    if (!sides.white || !sides.black) {
      void start();
      return;
    }
    const timer = window.setTimeout(start, selfPlayPauseMs);
    onCleanup(() => window.clearTimeout(timer));
  });

  return { automatic, canToggle, toggleSide, playOnce, stop, failed };
}
