import { editorPieces } from "../editor-presets.ts";
import { createMemo, createSignal, For, Show } from "solid-js";
import { castles, colorOf, startingFen } from "../rules/index.ts";
import type { Game, Piece, Rank } from "../rules/index.ts";
import { type EditorDraft, editFen, editorDraft, editPgn, movePiece, placePiece } from "./editor-draft";
import { describe } from "./board/piece-art";
import { createEditorPresets } from "./editor-presets";
import { EditorPresets } from "./EditorPresets";
import type { Progress } from "./progress";
import { PieceIcon } from "./Icon";
import styles from "./GameView.module.css";

export function createEditor(current: () => Game, progress: Progress) {
  const store = createEditorPresets(progress);
  const [tool, setTool] = createSignal<Piece | null>(null);
  let original: EditorDraft | undefined;
  const [draft, setDraft] = createSignal<EditorDraft>();
  const unlocked = createMemo(() => draft() !== undefined);
  const position = () => draft()?.position ?? current().position;

  function edit(position: Game["position"], fen?: string) {
    if (original) setDraft(editFen(original, position, fen));
  }

  function open(line: readonly Game[]) {
    original = editorDraft(line);
    setTool(null);
    setDraft(original);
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
    const edited = draft();
    const previous = original;
    original = undefined;
    setDraft(undefined);
    if (!edited || edited.invalid || edited.line === previous?.line || edited.pgn === previous?.pgn) return;
    return edited.line;
  }

  function Controls() {
    return (
      <>
        <div class={styles.palette}>
          <For each={editorPieces}>{piece => (
            <button aria-label={describe(piece)} title={describe(piece)} aria-pressed={tool() === piece}
              onClick={() => setTool(tool() === piece ? null : piece)}><PieceIcon piece={piece} /></button>
          )}</For>
        </div>
        <div class={styles.pair}>
          <button onClick={clear}>Clear</button>
          <button onClick={() => edit(position(), startingFen)}>Initial</button>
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
        <Show when={draft()}>{active => (
          <>
            <label class={styles.notation}>FEN
              <textarea aria-label="FEN" rows="3" spellcheck={false} value={active().fen}
                aria-invalid={active().invalid === "fen"} onFocus={event => event.currentTarget.select()}
                onInput={event => edit(position(), event.currentTarget.value)} />
            </label>
            <label class={styles.notation}>PGN
              <textarea aria-label="PGN" rows="3" spellcheck={false} value={active().pgn}
                aria-invalid={active().invalid === "pgn"} onFocus={event => event.currentTarget.select()}
                onInput={event => setDraft(editPgn(active(), event.currentTarget.value))} />
            </label>
            <EditorPresets store={store} draft={active()} stale={progress.stale()}
              load={fen => edit(position(), fen)} restore={setDraft} />
          </>
        )}</Show>
      </>
    );
  }

  const board = createMemo(() => unlocked() ? { squares: position().squares, tool: tool(), place, move } : undefined);
  return { unlocked, open, close, board, Controls };
}
