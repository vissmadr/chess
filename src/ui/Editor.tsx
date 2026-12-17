import { createSignal, For, Show } from "solid-js";
import { castles, createGame, pieceAt, toFen } from "../rules/index.ts";
import type { BoardSquares, Game, Piece, Rank } from "../rules/index.ts";
import { Board } from "./Board";
import type { BoardConfig } from "./board-config";
import { describe } from "./piece-art";
import { Icon, PieceIcon } from "./Icon";
import styles from "./GameView.module.css";

const pieces: Piece[] = ["K", "Q", "R", "B", "N", "P", "k", "q", "r", "b", "n", "p"];

export function Editor(props: {
  config: BoardConfig;
  game: Game;
  flipped: boolean;
  flip: () => void;
  start: (game: Game, ai: boolean) => void;
}) {
  const [draft, setDraft] = createSignal(props.game.position);
  const [tool, setTool] = createSignal<Piece | null>(null);
  const [fen, setFen] = createSignal(toFen(draft()));
  const [error, setError] = createSignal("");

  function update(position: Game["position"]) {
    setDraft(position);
    setFen(toFen(position));
    setError("");
  }

  function changeSquares(squares: BoardSquares, castling: string) {
    update({ ...draft(), squares, castling, enPassant: null, halfmoves: 0 });
  }

  function clear() {
    const row: Rank = [null, null, null, null, null, null, null, null];
    changeSquares([row, row, row, row, row, row, row, row], "");
  }

  function place(index: number) {
    const squares: [...BoardSquares] = [...draft().squares];
    const row = Math.floor(index / 8);
    const rank = squares[row];
    if (!rank) throw new Error("Missing editor rank.");
    const changed: [...Rank] = [...rank];
    changed[index % 8] = tool() === pieceAt(squares, index) ? null : tool();
    squares[row] = changed;
    const rights = castles.filter(castle => castle.king !== index && castle.rook !== index);
    changeSquares(squares, rights.filter(castle => draft().castling.includes(castle.right))
      .map(castle => castle.right).join(""));
  }

  function load(ai?: boolean) {
    let game: Game;
    try {
      game = createGame(fen());
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      return;
    }
    if (ai === undefined) update(game.position);
    else props.start(game, ai);
  }

  return (
    <>
      <div>
        <div class={styles.strip}>
          <strong>Board editor</strong>
          <button onClick={props.flip}><Icon name="flip" /> Flip board</button>
        </div>
        <Board game={props.game} config={props.config} flipped={props.flipped}
          disabled={false} editor={{ squares: draft().squares, place }} onMove={() => false} />
      </div>
      <section class={styles.panel} aria-label="Board editor">
        <h2>Pieces</h2>
        <div class={styles.palette}>
          <For each={pieces}>{piece => (
            <button aria-label={describe(piece)} title={describe(piece)} aria-pressed={tool() === piece}
              onClick={() => setTool(piece)}><PieceIcon piece={piece} /></button>
          )}</For>
        </div>
        <div class={styles.row}>
          <button aria-pressed={!tool()} onClick={() => setTool(null)}>Erase</button>
          <button onClick={clear}>Clear</button>
          <button onClick={() => update(createGame().position)}>Initial</button>
        </div>
        <label class={styles.field}>To move
          <select value={draft().turn} onChange={event => update({
            ...draft(), turn: event.currentTarget.value === "white" ? "white" : "black", enPassant: null,
          })}>
            <option value="white">White</option><option value="black">Black</option>
          </select>
        </label>
        <div>
          <h2>Castling</h2>
          <div class={styles.rights}>
            <For each={castles}>{castle => (
              <label>
                <input type="checkbox" checked={draft().castling.includes(castle.right)}
                  onChange={event => {
                    const rights = castles.filter(option => option === castle
                      ? event.currentTarget.checked : draft().castling.includes(option.right));
                    update({ ...draft(), castling: rights.map(option => option.right).join("") });
                  }} />
                {castle.king === 60 ? "White" : "Black"} {castle.rook > castle.king ? "O-O" : "O-O-O"}
              </label>
            )}</For>
          </div>
        </div>
        <label>Position (FEN)
          <textarea rows="3" spellcheck={false} value={fen()} onFocus={event => event.currentTarget.select()}
            onInput={event => { setFen(event.currentTarget.value); setError(""); }} />
        </label>
        <button onClick={() => load()}>Load FEN</button>
        <Show when={error()}><div role="alert">{error()}</div></Show>
        <div class={styles.row}>
          <button class={styles.primary} onClick={() => load(false)}>Play solo</button>
          <button class={styles.primary} onClick={() => load(true)}>Play vs AI</button>
        </div>
      </section>
    </>
  );
}
