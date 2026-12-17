import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";

import type { ComputerOptions, EngineSearch } from "../engines/types.ts";
import { applyMove, claimDraw, createGame, drawClaim, lastMoveText, notation, toFen } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { Board } from "./Board";
import type { BoardConfig } from "./board-config";
import styles from "./GameView.module.css";

function status(game: Game, thinking: boolean) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  const player = turn === "white" ? "White" : "Black";
  const action = thinking ? " is thinking…" : " to move";
  return player + action + (game.checkedKing === null ? "" : " · Check");
}

function history(game: Game) {
  const moves: string[] = [];
  let current = game;
  while (current.previous) {
    const { turn, fullmove } = current.previous.position;
    let prefix = "";
    if (turn === "white") prefix = `${fullmove}. `;
    else if (!current.previous.previous) prefix = `${fullmove}… `;
    moves.push(prefix + lastMoveText(current));
    current = current.previous;
  }
  if (moves.length && current.position.turn === "black") moves.push("");
  return moves.reverse();
}

export function GameView(props: { config: BoardConfig; computerOptions: ComputerOptions }) {
  const [game, setGame] = createSignal(createGame());
  const [computer, setComputer] = createSignal<Color | null>(null);
  const [preset, setPreset] = createSignal(props.computerOptions.defaultPreset);
  const [engineError, setEngineError] = createSignal("");
  const [fenError, setFenError] = createSignal("");
  const [isPositionDialogOpen, setPositionDialogOpen] = createSignal(false);
  const isComputerTurn = () => !game().result && game().position.turn === computer();
  const isSearching = () => isComputerTurn() && !isPositionDialogOpen();
  const claim = createMemo(() => isComputerTurn() ? null : drawClaim(game()));
  const moves = createMemo(() => history(game()));
  let moveList!: HTMLDivElement;
  let fenInput!: HTMLInputElement;
  let fenDialog!: HTMLDialogElement;

  const undoTarget = createMemo(() => {
    const current = game();
    if (current.beforeClaim && current.position.turn !== computer()) return current.beforeClaim;
    const previous = current.previous;
    return previous && previous.position.turn === computer() ? previous.previous : previous;
  });

  function play(move: Move) {
    if (isComputerTurn()) return;
    const next = applyMove(game(), move);
    if (next) setGame(next);
  }

  function openPositionDialog() {
    setFenError("");
    fenInput.value = toFen(game().position);
    fenDialog.showModal();
    setPositionDialogOpen(true);
    fenInput.select();
  }

  function loadPosition() {
    let next: Game;
    try {
      next = createGame(fenInput.value);
    } catch (error) {
      setFenError(error instanceof Error ? error.message : String(error));
      return;
    }
    setGame(next);
    fenDialog.close();
  }

  function computerFailed(error: unknown) {
    console.error("Chess computer failed.", error);
    setComputer(null);
    setEngineError("Computer unavailable. You can continue with two players.");
  }

  async function playComputerTurn(current: Game, search: EngineSearch, signal: AbortSignal) {
    try {
      const reply = await search(current, signal);
      if (signal.aborted || game() !== current) return;
      const next = "claim" in reply ? claimDraw(current) : applyMove(current, reply.move);
      if (!next) throw new Error("The computer returned an illegal reply.");
      setGame(next);
    } catch (error) {
      if (!signal.aborted && game() === current) computerFailed(error);
    }
  }

  createEffect(() => {
    if (moves().length) moveList.scrollTop = moveList.scrollHeight;
  });

  createEffect(() => {
    if (!isSearching()) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void playComputerTurn(game(), preset().search, controller.signal);
  });

  return (
    <main class={styles.game}>
      <header class={styles.header}>
        <h1>Chess</h1>
        <div role="status" class={styles.status}>
          <span class={styles.turn} data-color={game().position.turn} hidden={!!game().result} />
          {status(game(), isSearching())}
        </div>
      </header>
      <Board
        config={props.config}
        game={game()}
        disabled={isComputerTurn() || game().result !== null}
        flipped={computer() === "white"}
        onMove={play}
      />
      <section class={styles.controls} aria-label="Game controls">
        <label>
          Players
          <select value={computer() ?? "local"} onChange={(event) => {
            const value = event.currentTarget.value;
            setEngineError("");
            setComputer(value === "white" || value === "black" ? value : null);
          }}>
            <option value="local">Two players</option>
            <option value="black">Play as White</option>
            <option value="white">Play as Black</option>
          </select>
        </label>
        <Show when={computer()}>
          <label>
            Computer strength
            <select value={preset().id} onChange={(event) => {
              const next = props.computerOptions.presets.find(option => option.id === event.currentTarget.value);
              if (next) setPreset(next);
            }}>
              <For each={props.computerOptions.presets}>{option => (
                <option value={option.id}>{option.label}</option>
              )}</For>
            </select>
          </label>
          <Show when={preset().credit}>{(credit) => (
            <small class={styles.credit}>
              {credit().name} · <a href={credit().licenseUrl} target="_blank" rel="noopener">{credit().license}</a>
              {" · "}<a href={credit().sourceUrl} target="_blank" rel="noopener">Source</a>
            </small>
          )}</Show>
        </Show>
        <Show when={engineError()}><div role="alert">{engineError()}</div></Show>
        <div class={styles.actions}>
          <button type="button" class={styles.primary} onClick={() => setGame(createGame())}>New game</button>
          <button type="button" disabled={!undoTarget()} onClick={() => {
            const previous = undoTarget();
            if (previous) setGame(previous);
          }}>Undo</button>
        </div>
        <Show when={claim()}>{(available) => (
          <button type="button" onClick={() => {
            const drawn = claimDraw(game());
            if (drawn) setGame(drawn);
          }}>
            Claim draw
            <Show when={available().intended}>{(move) => " with " + notation(game(), move())}</Show>
          </button>
        )}</Show>
        <div class={styles.record}>
          <h2>Moves</h2>
          <div class={styles.moves} ref={moveList} tabIndex={0} aria-label="Move history">
            <For each={moves()} fallback={<span>—</span>}>{(move) => <span>{move}</span>}</For>
          </div>
        </div>
        <button type="button" onClick={openPositionDialog}>Position (FEN)</button>
      </section>
      <dialog
        ref={fenDialog}
        class={styles.position}
        aria-label="Position"
        onClose={() => setPositionDialogOpen(fenDialog.open)}
      >
        <form onSubmit={(event) => {
          event.preventDefault();
          loadPosition();
        }}>
          <label>Position (FEN)<input ref={fenInput} spellcheck={false} required /></label>
          <Show when={fenError()}><div role="alert">{fenError()}</div></Show>
          <div class={styles.actions}>
            <button type="submit" class={styles.primary}>Load position</button>
            <button type="button" onClick={() => fenDialog.close()}>Cancel</button>
          </div>
        </form>
      </dialog>
    </main>
  );
}
