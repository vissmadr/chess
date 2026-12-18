import { batch, createEffect, createMemo, createSignal, For, onCleanup, Show, untrack } from "solid-js";

import type { ComputerOptions, EngineSearch } from "../engines/types.ts";
import type { Drill } from "../openings/training.ts";
import { applyMove, claimDraw, createGame, drawClaim, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { Analysis } from "./Analysis";
import { Board } from "./Board";
import type { CoordinateMode } from "./board-canvas";
import type { BoardConfig } from "./board-config";
import { createCoordinates } from "./Coordinates";
import { createEditor } from "./Editor";
import { Evaluation } from "./Evaluation";
import { History } from "./History";
import { Icon, PieceIcon } from "./Icon";
import { material } from "./material";
import { createMoveInput } from "./MoveInput";
import { createOpenings } from "./Openings";
import { describe } from "./piece-art";
import type { Solution } from "./Practice";
import { createPractice } from "./Practice";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import styles from "./GameView.module.css";

const selfPlayPauseMs = 1000;

function status(game: Game) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  if (game.checkedKing !== null) return "Check";
  return "";
}

type HistoryState = Readonly<{
  line: readonly Game[];
  cursor: number;
  puzzle?: Solution;
  opening?: Drill | "explore";
}>;

export function GameView(props: { config: BoardConfig; computerOptions: ComputerOptions }) {
  const [history, setHistory] = createSignal<HistoryState>({ line: [createGame()], cursor: 0 });
  const [previous, setPrevious] = createSignal<{ history: HistoryState; flipped: boolean }>();
  const line = createMemo(() => history().line);
  const moveCount = () => line().length - 1;
  const cursor = () => history().cursor;
  const game = createMemo(() => {
    const current = line()[cursor()];
    if (!current) throw new Error("Missing board position.");
    return current;
  });
  const [automatic, setAutomatic] = createSignal({ white: false, black: false });
  const [once, setOnce] = createSignal(false);
  const [computerOpen, setComputerOpen] = createSignal(false);
  const [evaluationOpen, setEvaluationOpen] = createSignal(false);
  const [movesOpen, setMovesOpen] = createSignal(false);
  const [evaluationTime, setEvaluationTime] = createSignal(750);
  const [previewMove, setPreviewMove] = createSignal<Move>();
  let awaitingReply: Game | undefined;
  const { presets, defaultPreset } = props.computerOptions;
  const [difficulty, setDifficulty] = createSignal(presets.findIndex(option => option.id === defaultPreset.id));
  const preset = createMemo(() => {
    const option = presets[difficulty()];
    if (!option) throw new Error("Missing computer difficulty.");
    return option;
  });
  const [computerFailed, setComputerFailed] = createSignal(false);
  const [flipped, setFlipped] = createSignal(false);
  const [edgeCoordinates, setEdgeCoordinates] = createSignal(false);
  const [puzzles, setPuzzles] = createSignal(false);
  const trainer = createCoordinates();
  const editor = createEditor(game, position => start({ line: [position], cursor: 0 }));
  const practice = createPractice(() => history().puzzle, line, cursor, puzzle => {
    const first = puzzle.line[0];
    if (!first) throw new Error("Missing puzzle position.");
    start({ line: [first], cursor: 0, puzzle });
    setFlipped(first.position.turn === "black");
  });
  const inPlayMode = () => !editor.unlocked() && !trainer.enabled();
  const puzzlesVisible = () => puzzles() && inPlayMode();
  const openings = createOpenings(game, () => history().opening, (line, opening) => {
    start({ line, cursor: line.length - 1, opening });
    if (opening !== "explore") setFlipped(opening.side === "black");
  });
  const openingsVisible = () => openings.open() && inPlayMode();
  const replying = () => openingsVisible() && cursor() === moveCount() && openings.step()?.status === "reply";
  const canPlay = () => inPlayMode() && !replying();
  const keyboard = createMoveInput(game, () => canPlay() && (!game().result || puzzles()), flipped, play,
    key => puzzlesVisible() ? practice.command(key) : undefined);
  const promoting = () => !!keyboard.promotion.pending();
  const boardPreview = createMemo(() => trainer.enabled() ? undefined : keyboard.preview() ?? previewMove());
  const boardDisabled = () => trainer.enabled() ? !trainer.canAnswer() : replying() || (!editor.unlocked() && !!game().result);
  const canRequestMove = () => !trainer.enabled() && !!editor.preview()?.moves.length;
  const players = createMemo(() => material(game()));
  const searching = createMemo(() => inPlayMode() && !game().result && !promoting()
    && (once() || automatic()[game().position.turn]));
  const claim = createMemo(() => editor.unlocked() ? null : drawClaim(game()));
  const bottom = () => flipped() ? "black" : "white";
  const flip = () => setFlipped(value => !value);

  function coordinates(): CoordinateMode {
    if (trainer.enabled() && trainer.largeCoordinates()) return "all";
    return edgeCoordinates() ? "edges" : "none";
  }

  function stopComputer() {
    awaitingReply = undefined;
    setOnce(false);
    setAutomatic({ white: false, black: false });
    setComputerFailed(false);
  }

  function requestMove() {
    if (searching() || !canRequestMove() || !editor.lock()) return;
    leaveDrill();
    practice.setGuided(false);
    setComputerFailed(false);
    setOnce(true);
  }

  function toggleSide(color: Color) {
    if (!canRequestMove() || !editor.lock()) return;
    leaveDrill();
    practice.setGuided(false);
    setComputerFailed(false);
    setAutomatic(sides => ({ ...sides, [color]: !sides[color] }));
    // Enabling this side takes over any single move already in flight.
    if (color === game().position.turn) setOnce(false);
    if (awaitingReply?.position.turn === color) awaitingReply = undefined;
  }

  function start(next: HistoryState) {
    trainer.close();
    // Keep the original board across retries and consecutive exercises.
    if (!(history().puzzle && next.puzzle) && !(history().opening && next.opening)) {
      setPrevious({ history: history(), flipped: flipped() });
    }
    stopComputer();
    setHistory(next);
    if (!next.puzzle) setPuzzles(false);
    if (!next.opening) openings.close();
  }

  function restore() {
    const saved = previous();
    if (!saved) return;
    start(saved.history);
    setFlipped(saved.flipped);
    setPuzzles(!!saved.history.puzzle);
    if (saved.history.opening) openings.show();
  }

  function leaveDrill() {
    if (history().opening) setHistory({ ...history(), opening: "explore" });
  }

  function toggleOpenings() {
    if (openingsVisible()) return openings.close();
    if (!editor.lock()) return;
    trainer.close();
    setPuzzles(false);
    openings.show();
  }

  function togglePuzzles() {
    const opening = !puzzlesVisible();
    if (!editor.lock()) return;
    trainer.close();
    openings.close();
    setPuzzles(opening);
  }

  function toggleEditor() {
    if (editor.unlocked()) {
      editor.close();
      return;
    }
    trainer.close();
    stopComputer();
    editor.open();
  }

  function toggleCoordinates() {
    if (trainer.enabled()) return trainer.close();
    if (!editor.lock()) return;
    stopComputer();
    trainer.open();
  }

  function record(next: Game) {
    const index = cursor() + (next.beforeClaim ? 0 : 1);
    setOnce(false);
    setHistory({ ...history(), line: [...line().slice(0, index), next], cursor: index });
  }

  function setCursor(index: number) {
    stopComputer();
    setHistory({ ...history(), cursor: index });
  }

  function undo() {
    const before = game().beforeClaim;
    if (before) {
      stopComputer();
      setHistory({ ...history(), line: [...line().slice(0, cursor()), before] });
      return;
    }
    // Only pair a computer reply with the move that requested it.
    const count = game().previous === awaitingReply ? 2 : 1;
    setCursor(Math.max(0, cursor() - count));
  }

  function play(move: Move) {
    if (!canPlay()) return false;
    const next = applyMove(game(), move);
    if (!next) return false;
    awaitingReply = automatic()[next.position.turn] ? next : undefined;
    record(next);
    return true;
  }

  createEffect(() => {
    if (!replying() || promoting()) return;
    const current = game();
    const move = openings.step()?.moves[0];
    if (!move) throw new Error("Missing opening reply.");
    const timer = window.setTimeout(() => {
      const next = applyMove(current, move);
      if (!next) throw new Error("Invalid opening reply.");
      record(next);
    }, 450);
    onCleanup(() => window.clearTimeout(timer));
  });

  createEffect(() => {
    if (!puzzlesVisible() || promoting() || cursor() !== moveCount()) return;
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
      stopComputer();
      setComputerFailed(true);
      return;
    }
    batch(() => record(next));
  }

  createEffect(() => {
    if (!searching()) return;
    const current = game();
    const search = preset().search;
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const startSearch = () => playComputerTurn(current, search, controller.signal);
    // Pace self-play without restarting a turn when the other side is toggled.
    const sides = untrack(automatic);
    if (!sides.white || !sides.black) {
      void startSearch();
      return;
    }
    const timer = window.setTimeout(startSearch, selfPlayPauseMs);
    onCleanup(() => window.clearTimeout(timer));
  });

  function playerMarker(color: Color) {
    if (!inPlayMode()) return null;
    const { result, position } = game();
    if (!result) {
      return position.turn === color && <span class={styles.dot} role="img" aria-label="To move" />;
    }
    if (result !== "Checkmate") {
      return <span class={styles.result} title={result} aria-label="Draw" role="img">½</span>;
    }
    if (position.turn === color) return null;
    return <span class={styles.result} role="img" aria-label="Winner" title="Checkmate"><Icon name="trophy" /></span>;
  }

  function playerStrip(color: Color) {
    const player = () => players()[color];
    const captures = () => player().captures;
    const label = () => "Captured " + captures().map(describe).join(", ");
    return (
      <div class={styles.strip}>
        <PieceIcon piece={color === "white" ? "K" : "k"} />
        <strong class={styles.player}>
          {color === "white" ? "White" : "Black"}
          {playerMarker(color)}
          <Show when={automatic()[color]}><small>AI</small></Show>
        </strong>
        <div class={styles.material} hidden={!inPlayMode() || (captures().length === 0 && player().advantage <= 0)}>
          <Show when={captures().length > 0}>
            <span class={styles.captures} role="img" aria-label={label()} title={label()}>
              <For each={captures()}>{piece => <PieceIcon piece={piece} />}</For>
            </span>
          </Show>
          <Show when={player().advantage > 0}>
            <span title="Material advantage">+{player().advantage}</span>
          </Show>
        </div>
        <Show when={bottom() !== color}>
          <div class={styles.row}>
            <button onClick={flip} aria-label="Flip board" title="Flip board"><Icon name="flip" /></button>
            <button onClick={() => setEdgeCoordinates(value => !value)}
              aria-pressed={edgeCoordinates()} aria-label="Edge coordinates"
              title={edgeCoordinates() ? "Hide edge coordinates" : "Show edge coordinates"}>
              <Icon name="coordinates" />
            </button>
          </div>
        </Show>
      </div>
    );
  }

  return (
    <main class={styles.game} aria-label="Chess">
      <div class={styles.table}>
        <span role="status" class={styles.spoken}>{inPlayMode() && status(game())}</span>
        {playerStrip(flipped() ? "white" : "black")}
        <Board config={props.config} game={game()} flipped={flipped()} coordinates={coordinates()} onMove={play}
          editor={editor.board()} training={trainer.board()} disabled={boardDisabled()}
          promotion={keyboard.promotion} preview={boardPreview()} />
        <div class={styles.lower}>
          {playerStrip(bottom())}
          <keyboard.Controls />
        </div>
      </div>
      <div class={styles.tools} inert={promoting()}>
        <ToolPanel title="Editor" enabled={editor.unlocked()} onToggle={toggleEditor}>
          <editor.Controls />
        </ToolPanel>
        <ToolPanel title="Evaluation" detail={<PanelSpinner />} enabled={evaluationOpen()}
          onToggle={() => setEvaluationOpen(!evaluationOpen())}>
          <Evaluation game={editor.preview()} analyze={props.computerOptions.analyze}
            milliseconds={evaluationTime()} setMilliseconds={setEvaluationTime}
            play={play} canPlay={canPlay()} preview={setPreviewMove} />
        </ToolPanel>
        <Analysis line={line()} cursor={cursor()} go={setCursor} analyze={props.computerOptions.analyze}
          canNavigate={inPlayMode()} book={openings.book()} onOpen={openings.load} />
        <ToolPanel title="Computer" detail={<PanelSpinner />} enabled={computerOpen()} onToggle={() => {
          if (computerOpen()) stopComputer();
          setComputerOpen(!computerOpen());
        }}>
          <div class={styles.choices} role="group" aria-busy={searching()} aria-label="Computer moves">
            <button class={[styles.moveButton, computerFailed() && styles.errorBorder].filter(Boolean).join(" ")}
              disabled={!canRequestMove() || searching()} onClick={requestMove}>Move</button>
            <For each={["white", "black"] as const}>{side => (
              <button disabled={!canRequestMove()} aria-pressed={automatic()[side]} onClick={() => toggleSide(side)}>
                {side === "white" ? "AI White" : "AI Black"}
              </button>
            )}</For>
          </div>
          <span class={styles.spoken} role="alert">{computerFailed() ? "Computer unavailable" : ""}</span>
          <label class={styles.slider}>
            Difficulty
            <strong>{preset().label}</strong>
            <input type="range" min="0" max={presets.length - 1} value={difficulty()}
              aria-label="Difficulty" aria-valuetext={preset().label}
              onInput={event => setDifficulty(event.currentTarget.valueAsNumber)} />
          </label>
        </ToolPanel>
        <openings.Panel enabled={openingsVisible()} toggle={toggleOpenings} play={play} preview={setPreviewMove}
          leave={leaveDrill} cursor={cursor()} last={moveCount()} go={setCursor} />
        <ToolPanel title="Puzzles" enabled={puzzlesVisible()} onToggle={togglePuzzles}
          detail={<Show when={history().puzzle}>{puzzle => <small>Rating {puzzle().rating}</small>}</Show>}>
          <practice.Controls stopAI={stopComputer} />
        </ToolPanel>
        <ToolPanel title="Coordinates" enabled={trainer.enabled()} onToggle={toggleCoordinates}>
          <trainer.Controls />
        </ToolPanel>
        <ToolPanel title="Moves" enabled={movesOpen()} onToggle={() => setMovesOpen(!movesOpen())}>
          <section class={styles.history} aria-label="Game controls" inert={!inPlayMode()}>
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
        </ToolPanel>
      </div>
    </main>
  );
}
