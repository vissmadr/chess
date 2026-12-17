import { batch, createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";

import type { ComputerOptions, EngineSearch } from "../engines/types.ts";
import { applyMove, claimDraw, createGame, drawClaim, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { Board } from "./Board";
import type { BoardConfig } from "./board-config";
import { Editor } from "./Editor";
import { History } from "./History";
import { Icon, PieceIcon } from "./Icon";
import { createPractice } from "./Practice";
import styles from "./GameView.module.css";

function status(game: Game, thinking: boolean) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  const player = turn === "white" ? "White" : "Black";
  const action = thinking ? " is thinking…" : " to move";
  return player + action + (game.checkedKing === null ? "" : " · Check");
}

type Mode = "play" | "editor" | "puzzle";
const modes = [
  { id: "play", label: "Play" },
  { id: "editor", label: "Editor" },
  { id: "puzzle", label: "Puzzles" },
] as const;

export function GameView(props: { config: BoardConfig; computerOptions: ComputerOptions }) {
  const [mode, setMode] = createSignal<Mode>("play");
  const [history, setHistory] = createSignal({ line: [createGame()], cursor: 0 });
  const line = createMemo(() => history().line);
  const cursor = () => history().cursor;
  const [editorSource, setEditorSource] = createSignal<Game>();

  const [computer, setComputer] = createSignal<Color | null>(null);
  const [preset, setPreset] = createSignal(props.computerOptions.defaultPreset);
  const [engineError, setEngineError] = createSignal("");
  const [flipped, setFlipped] = createSignal(false);
  const practicing = () => mode() === "puzzle";
  const practice = createPractice(practicing, setFlipped);
  const filtering = () => practicing() && practice.filtering();
  const reviewing = () => cursor() < line().length - 1;
  const game = createMemo(() => {
    const puzzle = practicing() ? practice.game() : undefined;
    const current = puzzle ?? line()[cursor()];
    if (!current) throw new Error("Missing board position.");
    return current;
  });
  const searching = () => mode() === "play" && !reviewing() && !game().result && game().position.turn === computer();
  const claim = createMemo(() => mode() === "play" && !searching() ? drawClaim(game()) : null);
  const bottom = () => flipped() ? "black" : "white";
  const flip = () => setFlipped(value => !value);

  function chooseOpponent(color: Color | null) {
    setEngineError("");
    setComputer(color);
    if (color) setFlipped(color === "white");
  }

  function start(games: Game[], ai: boolean) {
    const current = games.at(-1);
    if (!current) throw new Error("Cannot start without a position.");
    batch(() => {
      setHistory({ line: games, cursor: games.length - 1 });
      chooseOpponent(ai ? (current.position.turn === "white" ? "black" : "white") : null);
      setMode("play");
    });
  }

  function append(next: Game) {
    const index = cursor() + 1;
    setHistory({ line: [...line().slice(0, index), next], cursor: index });
  }

  function replaceCurrent(current: Game) {
    setHistory({ line: [...line().slice(0, cursor()), current], cursor: cursor() });
  }

  function setCursor(index: number) {
    setHistory({ line: line(), cursor: index });
  }

  function newGame() {
    setEngineError("");
    setHistory({ line: [createGame()], cursor: 0 });
  }

  function undo() {
    const before = game().beforeClaim;
    if (before && game().position.turn !== computer()) {
      replaceCurrent(before);
      return;
    }
    const count = game().previous?.position.turn === computer() ? 2 : 1;
    setCursor(Math.max(0, cursor() - count));
  }

  function navigate(next: Mode) {
    if (next === mode()) return;
    if (next === "editor") setEditorSource(game());
    setMode(next);
    if (next === "puzzle") setFlipped(practice.side() === "black");
    if (next === "play" && computer()) setFlipped(computer() === "white");
  }

  function play(move: Move) {
    if (practicing()) return practice.play(move);
    if (searching()) return false;
    const next = applyMove(game(), move);
    if (!next) return false;
    append(next);
    return true;
  }

  async function playComputerTurn(current: Game, search: EngineSearch, signal: AbortSignal) {
    try {
      const reply = await search(current, signal);
      if (signal.aborted || game() !== current) return;
      const next = "claim" in reply ? claimDraw(current) : applyMove(current, reply.move);
      if (!next) throw new Error("The computer returned an illegal reply.");
      if (next.beforeClaim) replaceCurrent(next);
      else append(next);
    } catch (error) {
      if (signal.aborted || game() !== current) return;
      console.error("Chess computer failed.", error);
      setComputer(null);
      setEngineError("Computer unavailable. Continue solo or choose another opponent.");
    }
  }

  createEffect(() => {
    if (!searching()) return;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    void playComputerTurn(game(), preset().search, controller.signal);
  });

  function player(color: Color) {
    const name = color === "white" ? "White" : "Black";
    if (practicing()) return practice.side() === color ? "You" : "Opponent";
    if (!computer()) return name;
    return computer() === color ? "AI · " + preset().label : "You";
  }

  function playerStrip(color: Color) {
    return (
      <div class={styles.strip}>
        <PieceIcon piece={color === "white" ? "K" : "k"} />
        <strong>{player(color)}</strong>
        <Show when={!game().result && game().position.turn === color}><span class={styles.dot} /></Show>
        <Show when={bottom() !== color} fallback={<span role="status">{status(game(), searching())}</span>}>
          <button onClick={flip}><Icon name="flip" /> Flip board</button>
        </Show>
      </div>
    );
  }

  return (
    <main class={styles.game}>
      <header class={styles.header}>
        <h1><PieceIcon piece="N" /> Chess</h1>
        <nav aria-label="Chess modes">
          <For each={modes}>{item => (
            <button aria-pressed={mode() === item.id} onClick={() => navigate(item.id)}>
              <Icon name={item.id} /> {item.label}
            </button>
          )}</For>
        </nav>
      </header>
      <Show when={filtering()}><practice.Setup /></Show>
      <Show when={mode() === "editor"}>
        <Editor config={props.config} game={editorSource() ?? game()} flipped={flipped()} flip={flip}
          start={(position, ai) => start([position], ai)} />
      </Show>
      <Show when={mode() !== "editor" && !filtering()}>
        <div>
          {playerStrip(flipped() ? "white" : "black")}
          <Board config={props.config} game={game()} flipped={flipped()} onMove={play}
            disabled={searching() || !!game().result || (practicing() && practice.disabled())} />
          {playerStrip(bottom())}
        </div>
        <section class={styles.panel} aria-label="Game controls">
          <Show when={!practicing()} fallback={<practice.Controls start={start} />}>
            <h2>Play</h2>
            <div class={styles.row}>
              <button aria-pressed={!computer()} onClick={() => chooseOpponent(null)}><Icon name="solo" /> Solo</button>
              <button aria-pressed={!!computer()} onClick={() => chooseOpponent(computer() ?? (flipped() ? "white" : "black"))}>
                <Icon name="ai" /> Vs AI
              </button>
            </div>
            <Show when={computer()} fallback={<p>Play both sides or pass the board.</p>}>
              <label class={styles.field}>Play as
                <select value={computer() === "white" ? "black" : "white"}
                  onChange={event => chooseOpponent(event.currentTarget.value === "white" ? "black" : "white")}>
                  <option value="white">White</option><option value="black">Black</option>
                </select>
              </label>
              <label class={styles.field}>Opponent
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
            </Show>
            <Show when={engineError()}><div role="alert">{engineError()}</div></Show>
            <Show when={reviewing()}>
              <button onClick={() => replaceCurrent(game())}>
                {computer() ? "Resume vs AI here" : "Continue from here"}
              </button>
            </Show>
            <Show when={claim()}>{available => (
              <button onClick={() => {
                const drawn = claimDraw(game());
                if (drawn) replaceCurrent(drawn);
              }}>
                Claim draw
                <Show when={available().intended}>{move => " with " + notation(game(), move())}</Show>
              </button>
            )}</Show>
            <History line={line()} cursor={cursor()} go={setCursor} />
            <div class={styles.row}>
              <button disabled={!cursor() && !game().beforeClaim} onClick={undo}><Icon name="undo" /> Undo</button>
              <button class={styles.primary} onClick={newGame}>
                <Icon name="add" /> New game
              </button>
            </div>
          </Show>
        </section>
      </Show>
    </main>
  );
}
