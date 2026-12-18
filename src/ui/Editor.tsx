import { batch, createMemo, createSignal, For, Show } from "solid-js";
import { castles, createGame } from "../rules/index.ts";
import type { Game, Piece, Rank } from "../rules/index.ts";
import { editorDraft, placePiece } from "./editor-draft";
import { describe } from "./piece-art";
import { PieceIcon } from "./Icon";
import styles from "./GameView.module.css";

const pieces: Piece[] = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"];

export function createEditor(current: () => Game, commit: (game: Game) => void) {
  const [unlocked, setUnlocked] = createSignal(false);
  const [tool, setTool] = createSignal<Piece | null>(null);
  const [draft, setDraft] = createSignal(editorDraft(current(), current().position));
  const position = () => draft().position;
  const preview = createMemo(() => unlocked() ? draft().game : current());
  let alert: HTMLDivElement | undefined;

  function edit(position: Game["position"], fen?: string) {
    setDraft(editorDraft(current(), position, fen));
  }

  function open() {
    edit(current().position);
    setUnlocked(true);
  }

  function cancel() {
    setUnlocked(false);
  }

  function clear() {
    const row: Rank = [null, null, null, null, null, null, null, null];
    edit({
      ...position(), squares: [row, row, row, row, row, row, row, row],
      castling: "", enPassant: null, halfmoves: 0,
    });
  }

  function place(index: number) {
    const next = placePiece(position(), index, tool());
    if (next !== position()) edit(next);
  }

  function lock() {
    if (!unlocked()) return true;
    const game = draft().game;
    if (!game) {
      alert?.scrollIntoView({ block: "nearest" });
      return false;
    }
    batch(() => {
      if (game !== current()) commit(game);
      cancel();
    });
    return true;
  }

  function Controls() {
    return (
      <section class={styles.panel} aria-label="Board editor">
        <h2>Board unlocked <small>Place or erase pieces</small></h2>
        <div class={styles.palette}>
          <For each={pieces}>{piece => (
            <button aria-label={describe(piece)} title={describe(piece)} aria-pressed={tool() === piece}
              onClick={() => setTool(piece)}><PieceIcon piece={piece} /></button>
          )}</For>
        </div>
        <div class={styles.row}>
          <button aria-pressed={!tool()} onClick={() => setTool(null)}>Erase</button>
          <button onClick={clear}>Clear</button>
          <button onClick={() => edit(createGame().position)}>Initial</button>
        </div>
        <label class={styles.field}>To move
          <select value={position().turn} onChange={event => edit({
            ...position(), turn: event.currentTarget.value === "white" ? "white" : "black", enPassant: null,
          })}>
            <option value="white">White</option><option value="black">Black</option>
          </select>
        </label>
        <div>
          <h2>Castling</h2>
          <div class={styles.rights}>
            <For each={castles}>{castle => (
              <label>
                <input type="checkbox" checked={position().castling.includes(castle.right)}
                  onChange={event => {
                    const rights = castles.filter(option => option === castle
                      ? event.currentTarget.checked : position().castling.includes(option.right));
                    edit({ ...position(), castling: rights.map(option => option.right).join("") });
                  }} />
                {castle.king === 60 ? "White" : "Black"} {castle.rook > castle.king ? "O-O" : "O-O-O"}
              </label>
            )}</For>
          </div>
        </div>
        <label>Position (FEN)
          <textarea rows="3" spellcheck={false} value={draft().fen} onFocus={event => event.currentTarget.select()}
            aria-invalid={!!draft().error} onInput={event => edit(position(), event.currentTarget.value)} />
        </label>
        <Show when={draft().error}><div ref={alert} role="alert">{draft().error}</div></Show>
        <div class={styles.row}>
          <button onClick={cancel}>Cancel</button>
          <button class={styles.primary} onClick={lock}>Lock &amp; play</button>
        </div>
      </section>
    );
  }

  const board = () => unlocked() ? { squares: position().squares, place } : undefined;
  return { unlocked, open, lock, board, preview, Controls };
}
