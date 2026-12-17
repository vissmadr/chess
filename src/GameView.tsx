import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";

import { Board } from "./Board";
import type { BoardConfig } from "./board-config";
import { createSearchRequest } from "./computer/search";
import type { Difficulty, Reply } from "./computer/search";
import { toFen } from "./rules/fen";
import { applyMove, claimDraw, createGame, drawClaim, lastMoveText, notation } from "./rules/game";
import type { Game } from "./rules/game";
import type { Color, Move } from "./rules/position";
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

export function GameView(props: { config: BoardConfig }) {
  const [game, setGame] = createSignal(createGame());
  const [computer, setComputer] = createSignal<Color | null>(null);
  const [difficulty, setDifficulty] = createSignal<Difficulty>("normal");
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

  createEffect(() => {
    if (moves().length) moveList.scrollTop = moveList.scrollHeight;
  });

  createEffect(() => {
    if (!isSearching()) return;
    const current = game();
    const request = createSearchRequest(current, difficulty());
    try {
      const worker = new Worker(new URL("./computer/worker.ts", import.meta.url), { type: "module" });
      onCleanup(() => {
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        worker.terminate();
      });
      worker.onerror = (event) => {
        event.preventDefault();
        computerFailed(event.error ?? event.message);
      };
      worker.onmessageerror = () => computerFailed("Could not read the computer's reply.");
      worker.onmessage = ({ data }: MessageEvent<Reply>) => {
        if (game() !== current) return;
        const next = "claim" in data ? claimDraw(current) : applyMove(current, data.move);
        if (next) setGame(next);
        else computerFailed("The computer returned an illegal reply.");
      };
      worker.postMessage(request);
    } catch (error) {
      computerFailed(error);
    }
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
            <select value={difficulty()} onChange={(event) => {
              const value = event.currentTarget.value;
              if (value === "easy" || value === "normal" || value === "hard") setDifficulty(value);
            }}>
              <option value="easy">Easy</option>
              <option value="normal">Normal</option>
              <option value="hard">Hard</option>
            </select>
          </label>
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
