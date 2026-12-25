import { batch, createMemo, createSignal, For } from "solid-js";
import { castles, colorOf } from "../rules/index.ts";
import type { Game, Piece, Rank } from "../rules/index.ts";
import { editorDraft, movePiece, placePiece } from "./editor-draft";
import { describe } from "./board/piece-art";
import { editorPresets } from "./editor-presets";
import { Pieces } from "./Pieces";
import pieceList from "./PieceList.module.css";
import { PieceIcon } from "./Icon";
import styles from "./GameView.module.css";

const pieces = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"] as const;

export function createEditor(current: () => Game, commit: (game: Game) => void) {
  const [tool, setTool] = createSignal<Piece | null>(null);
  const [draft, setDraft] = createSignal<ReturnType<typeof editorDraft>>();
  const unlocked = createMemo(() => draft() !== undefined);
  const position = () => draft()?.position ?? current().position;

  function edit(position: Game["position"], fen?: string) {
    setDraft(editorDraft(current(), position, fen));
  }

  function open() {
    edit(current().position);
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

  function move(from: number, to: number) {
    const next = movePiece(position(), from, to);
    if (next !== position()) edit(next);
  }

  function close() {
    const active = draft();
    if (!active) return;
    batch(() => {
      if (active.game && active.game !== current()) commit(active.game);
      setDraft(undefined);
    });
  }

  function Controls() {
    return (
      <>
        <div class={styles.palette}>
          <For each={pieces}>{piece => (
            <button aria-label={describe(piece)} title={describe(piece)} aria-pressed={tool() === piece}
              onClick={() => setTool(tool() === piece ? null : piece)}><PieceIcon piece={piece} /></button>
          )}</For>
        </div>
        <div class={styles.pair}>
          <button aria-pressed={!tool()} onClick={() => setTool(null)}>Select</button>
          <button onClick={clear}>Clear</button>
        </div>
        <div class={styles.checkboxes} role="group" aria-label="Castling and side to move">
          <For each={castles}>{castle => (
            <label>
              <input type="checkbox" checked={position().castling.includes(castle.right)}
                onChange={event => {
                  const rights = castles.filter(option => option === castle
                    ? event.currentTarget.checked : position().castling.includes(option.right));
                  edit({ ...position(), castling: rights.map(option => option.right).join("") });
                }} />
              {colorOf(castle.right) === "white" ? "White" : "Black"} {castle.rook > castle.king ? "O-O" : "O-O-O"}
            </label>
          )}</For>
          <For each={["white", "black"] as const}>{turn => (
            <label>
              <input type="checkbox" checked={position().turn === turn}
                onClick={event => {
                  if (position().turn === turn) return event.preventDefault();
                  edit({ ...position(), turn, enPassant: null });
                }} />
              {turn === "white" ? "White Move" : "Black Move"}
            </label>
          )}</For>
        </div>
        <textarea aria-label="FEN" rows="3" spellcheck={false} value={draft()?.fen}
          aria-invalid={!draft()?.game} onFocus={event => event.currentTarget.select()}
          onInput={event => edit(position(), event.currentTarget.value)} />
        <div class={pieceList.presets} role="group" aria-label="Position presets">
          <For each={editorPresets}>{preset => (
            <button class={pieceList.row} aria-pressed={draft()?.fen === preset.fen}
              onClick={() => edit(position(), preset.fen)}>
              <Pieces pieces={preset.icon} />{preset.name}
            </button>
          )}</For>
        </div>
      </>
    );
  }

  const board = createMemo(() => unlocked() ? { squares: position().squares, tool: tool(), place, move } : undefined);
  return { unlocked, open, close, board, Controls };
}
