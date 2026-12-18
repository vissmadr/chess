import { batch, createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";

import type { ComputerOptions, EngineSearch } from "../engines/types.ts";
import { applyMove, claimDraw, createGame, drawClaim, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { Board } from "./Board";
import type { BoardConfig } from "./board-config";
import { createEditor } from "./Editor";
import { Evaluation } from "./Evaluation";
import { History } from "./History";
import { Icon, PieceIcon } from "./Icon";
import { material } from "./material";
import { describe } from "./piece-art";
import type { Solution } from "./Practice";
import { createPractice } from "./Practice";
import styles from "./GameView.module.css";

function status(game: Game, thinking: boolean) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  if (game.checkedKing !== null) return "Check";
  return thinking ? "Thinking…" : "";
}

type HistoryState = Readonly<{
  line: readonly Game[];
  cursor: number;
  puzzle?: Solution;
}>;

export function GameView(props: { config: BoardConfig; computerOptions: ComputerOptions }) {
  const [history, setHistory] = createSignal<HistoryState>({ line: [createGame()], cursor: 0 });
  const [previous, setPrevious] = createSignal<{ history: HistoryState; flipped: boolean }>();
  const line = createMemo(() => history().line);
  const cursor = () => history().cursor;
  const game = createMemo(() => {
    const current = line()[cursor()];
    if (!current) throw new Error("Missing board position.");
    return current;
  });
  const [computer, setComputer] = createSignal<Color | "once" | null>(null);
  let awaitingReply: Game | undefined;
  const [preset, setPreset] = createSignal(props.computerOptions.defaultPreset);
  const [engineError, setEngineError] = createSignal("");
  const [flipped, setFlipped] = createSignal(false);
  const [puzzles, setPuzzles] = createSignal(false);
  let tools!: HTMLDivElement;
  const editor = createEditor(game, position => start({ line: [position], cursor: 0 }));
  const practice = createPractice(() => history().puzzle, line, cursor, puzzle => {
    const first = puzzle.line[0];
    if (!first) throw new Error("Missing puzzle position.");
    start({ line: [first], cursor: 0, puzzle });
    setFlipped(first.position.turn === "black");
  });
  const boardDisabled = () => !editor.unlocked() && !!game().result;
  const canPlay = () => !!editor.preview()?.moves.length;
  const players = createMemo(() => material(game()));
  const searching = () => !editor.unlocked() && !game().result
    && (computer() === "once" || game().position.turn === computer());
  const claim = createMemo(() => editor.unlocked() ? null : drawClaim(game()));
  const bottom = () => flipped() ? "black" : "white";
  const flip = () => setFlipped(value => !value);

  function chooseComputer(side: Color | "once" | null) {
    if (side && !editor.lock()) return;
    awaitingReply = undefined;
    setEngineError("");
    setComputer(side);
    if (side) practice.setGuided(false);
  }

  function start(next: HistoryState) {
    tools.scrollTop = 0;
    // Keep the original game available across retries and consecutive puzzles.
    if (!history().puzzle || !next.puzzle) setPrevious({ history: history(), flipped: flipped() });
    chooseComputer(null);
    setHistory(next);
    if (!next.puzzle) setPuzzles(false);
  }

  function restore() {
    const saved = previous();
    if (!saved) return;
    start(saved.history);
    setFlipped(saved.flipped);
    setPuzzles(!!saved.history.puzzle);
  }

  function togglePuzzles() {
    const opening = !puzzles() || editor.unlocked();
    if (!editor.lock()) return;
    setPuzzles(opening);
    tools.scrollTop = 0;
  }

  function toggleEditor() {
    if (editor.unlocked()) {
      editor.lock();
      return;
    }
    chooseComputer(null);
    editor.open();
    tools.scrollTop = 0;
  }

  function record(next: Game) {
    const index = cursor() + (next.beforeClaim ? 0 : 1);
    if (computer() === "once") setComputer(null);
    setHistory({ ...history(), line: [...line().slice(0, index), next], cursor: index });
  }

  function setCursor(index: number) {
    chooseComputer(null);
    setHistory({ ...history(), cursor: index });
  }

  function undo() {
    const before = game().beforeClaim;
    if (before) {
      chooseComputer(null);
      setHistory({ ...history(), line: [...line().slice(0, cursor()), before] });
      return;
    }
    // Only pair a computer reply with the move that requested it.
    const count = game().previous === awaitingReply ? 2 : 1;
    setCursor(Math.max(0, cursor() - count));
  }

  function play(move: Move) {
    if (editor.unlocked()) return false;
    const next = applyMove(game(), move);
    if (!next) return false;
    awaitingReply = next.position.turn === computer() ? next : undefined;
    record(next);
    return true;
  }

  createEffect(() => {
    if (!puzzles() || editor.unlocked() || computer() || cursor() !== line().length - 1) return;
    const move = practice.reply();
    if (!move || game().result) return;
    const timer = window.setTimeout(() => play(move), 450);
    onCleanup(() => window.clearTimeout(timer));
  });

  async function playComputerTurn(current: Game, search: EngineSearch, signal: AbortSignal) {
    let next: Game | null;
    try {
      const reply = await search(current, signal);
      if (signal.aborted || game() !== current) return;
      next = "claim" in reply ? claimDraw(current) : applyMove(current, reply.move);
      if (!next) throw new Error("The computer returned an illegal reply.");
    } catch (error) {
      if (signal.aborted || game() !== current) return;
      console.error("Chess computer failed.", error);
      chooseComputer(null);
      setEngineError("Computer unavailable. Play manually or try again.");
      return;
    }
    batch(() => record(next));
  }

  createEffect(() => {
    if (!searching()) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void playComputerTurn(game(), preset().search, controller.signal);
  });

  function playerStrip(color: Color) {
    const player = () => players()[color];
    const captures = () => player().captures;
    const label = () => "Captured " + captures().map(describe).join(", ");
    return (
      <div class={styles.strip}>
        <PieceIcon piece={color === "white" ? "K" : "k"} />
        <div>
          <strong class={styles.player}>
            {color === "white" ? "White" : "Black"}
            <Show when={computer() === color}><small>AI</small></Show>
            <Show when={!editor.unlocked() && !game().result && game().position.turn === color}>
              <span class={styles.dot} role="img" aria-label="To move" />
            </Show>
          </strong>
          <div class={styles.material} hidden={editor.unlocked()}>
            <Show when={captures().length > 0}>
              <span class={styles.captures} role="img" aria-label={label()} title={label()}>
                <For each={captures()}>{piece => <PieceIcon piece={piece} />}</For>
              </span>
            </Show>
            <Show when={player().advantage > 0}>
              <span title="Material advantage">+{player().advantage}</span>
            </Show>
          </div>
        </div>
        <Show when={bottom() !== color} fallback={<span role="status">{editor.unlocked() ? "Board unlocked" : status(game(), searching())}</span>}>
          <button onClick={flip} aria-label="Flip board"><Icon name="flip" /><span>Flip board</span></button>
        </Show>
      </div>
    );
  }

  return (
    <main class={styles.game}>
      <header class={styles.header}>
        <h1><PieceIcon piece="N" /> Chess</h1>
        <nav aria-label="Board tools">
          <button disabled={editor.unlocked()} onClick={() => start({ line: [createGame()], cursor: 0 })}>
            <Icon name="add" /> New game
          </button>
          <button aria-expanded={puzzles() && !editor.unlocked()} onClick={togglePuzzles}>
            <Icon name="puzzle" /> Puzzles
          </button>
          <button aria-pressed={editor.unlocked()} onClick={toggleEditor}>
            <Icon name="editor" /> {editor.unlocked() ? "Lock board" : "Unlock board"}
          </button>
        </nav>
      </header>
      <div class={styles.table}>
        {playerStrip(flipped() ? "white" : "black")}
        <Board config={props.config} game={game()} flipped={flipped()} onMove={play}
          editor={editor.board()} disabled={boardDisabled()} />
        {playerStrip(bottom())}
      </div>
      <div class={styles.tools} ref={tools}>
        <Show when={editor.unlocked()}><editor.Controls /></Show>
        <Show when={puzzles() && !editor.unlocked()}>
          <practice.Controls stopAI={() => chooseComputer(null)} />
        </Show>
        <Evaluation game={editor.preview()} analyze={props.computerOptions.analyze}
          play={play} editing={editor.unlocked()} />
        <section class={styles.panel} aria-label="Computer">
          <h2><Icon name="ai" /> Computer
            <button class={styles.action} disabled={!canPlay()}
              onClick={() => chooseComputer(searching() ? null : "once")}
              title={searching() ? "Cancel search" : "Play one move and turn off automatic play"}>
              {searching() ? "Stop AI" : "AI move"}
            </button>
          </h2>
          <div class={styles.row} role="group" aria-label="Automatic AI moves">
            <For each={[null, "white", "black"] as const}>{side => (
              <button disabled={side !== null && !canPlay()} aria-pressed={computer() === side}
                onClick={() => chooseComputer(side)}>
                {side === "white" ? "AI White" : side === "black" ? "AI Black" : "Off"}
              </button>
            )}</For>
          </div>
          <label class={styles.field}>Difficulty
            <select value={preset().id} onChange={event => {
              const next = props.computerOptions.presets.find(option => option.id === event.currentTarget.value);
              if (next) setPreset(next);
            }}>
              <For each={props.computerOptions.presets}>{option => (
                <option value={option.id}>{option.label}</option>
              )}</For>
            </select>
          </label>
          <Show when={preset().credit}>{credit => (
            <small>{credit().name} · <a href={credit().licenseUrl} target="_blank" rel="noopener">{credit().license}</a>
              {" · "}<a href={credit().sourceUrl} target="_blank" rel="noopener">Source</a>
            </small>
          )}</Show>
          <Show when={engineError()}><div role="alert">{engineError()}</div></Show>
        </section>
        <section class={styles.panel} aria-label="Game controls" inert={editor.unlocked()}>
          <Show when={claim()}>{available => (
            <button onClick={() => {
              const drawn = claimDraw(game());
              if (drawn) record(drawn);
            }}>
              Claim draw
              <Show when={available().intended}>{move => " with " + notation(game(), move())}</Show>
            </button>
          )}</Show>
          <History line={line()} cursor={cursor()} go={setCursor} />
          <div class={styles.row}>
            <button disabled={!cursor() && !game().beforeClaim} onClick={undo}><Icon name="undo" /> Undo</button>
            <Show when={previous()}><button onClick={restore}>Previous board</button></Show>
          </div>
        </section>
      </div>
    </main>
  );
}
