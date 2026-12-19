import { batch, createEffect, createMemo, createSignal, For, onCleanup, onMount, Show, untrack } from "solid-js";

import type { ComputerOptions, EngineSearch } from "../engines/types.ts";
import { createTrainingLine } from "../openings/training.ts";
import type { TrainingLine } from "../openings/training.ts";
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
import { createOpeningBook } from "./OpeningBook";
import { OpeningExplorer } from "./OpeningExplorer";
import { createOpenings } from "./Openings";
import { describe } from "./piece-art";
import type { Solution } from "./Practice";
import { createPractice } from "./Practice";
import { createPanelShortcuts, PanelSpinner, ToolPanel } from "./ToolPanel";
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
  session?:
    | { kind: "puzzle"; solution: Solution }
    | { kind: "opening"; training: TrainingLine }
    | { kind: "explore" };
}>;

export function GameView(props: { config: BoardConfig; computerOptions: ComputerOptions }) {
  let main!: HTMLElement;
  const shortcuts = createPanelShortcuts();
  const [history, setHistory] = createSignal<HistoryState>({ line: [createGame()], cursor: 0 });
  const [previous, setPrevious] = createSignal<{ history: HistoryState; flipped: boolean }>();
  const line = createMemo(() => history().line);
  const moveCount = () => line().length - 1;
  const cursor = () => history().cursor;
  const atEnd = createMemo(() => cursor() === moveCount());
  const session = createMemo(() => history().session);
  const puzzle = createMemo(() => {
    const current = session();
    if (current?.kind === "puzzle") return current.solution;
  });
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
  const [exploreOpen, setExploreOpen] = createSignal(false);
  const [openingsOpen, setOpeningsOpen] = createSignal(false);
  const [puzzles, setPuzzles] = createSignal(false);
  const trainer = createCoordinates();
  const editor = createEditor(game, position => start({ line: [position], cursor: 0 }));
  const practice = createPractice(puzzle, line, cursor, puzzle => {
    const first = puzzle.line[0];
    if (!first) throw new Error("Missing puzzle position.");
    start({ line: [first], cursor: 0, session: { kind: "puzzle", solution: puzzle } });
    setFlipped(first.position.turn === "black");
  });
  const inPlayMode = () => !editor.unlocked() && !trainer.enabled();
  const puzzlesVisible = () => puzzles() && inPlayMode();
  const openingsVisible = () => openingsOpen() && inPlayMode();
  const openingBook = createOpeningBook();
  const activeOpening = createMemo(() => {
    const current = session();
    if (openingsVisible() && current?.kind === "opening") return current.training;
  });
  const openings = createOpenings(openingBook.book, game, activeOpening, atEnd, chooseSide);
  const waitingForOpening = () => !!activeOpening() && (!openingBook.book() || !!openings.reply());
  const canPlay = () => inPlayMode() && !waitingForOpening();
  const keyboard = createMoveInput(game,
    () => !shortcuts.active() && inPlayMode() && (!game().result || puzzles() || !!activeOpening()),
    () => waitingForOpening() || !!game().result, flipped, play);
  const promoting = () => !!keyboard.promotion.pending();
  const boardPreview = createMemo(() => trainer.enabled() ? undefined : keyboard.preview() ?? previewMove());
  const boardDisabled = () => trainer.enabled() ? !trainer.canAnswer() : !editor.unlocked() && (waitingForOpening() || !!game().result);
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
    if (activeOpening()) setOpeningsOpen(false);
    practice.setGuided(false);
    setComputerFailed(false);
    setOnce(true);
  }

  function toggleSide(color: Color) {
    if (!canRequestMove() || !editor.lock()) return;
    if (activeOpening()) setOpeningsOpen(false);
    practice.setGuided(false);
    setComputerFailed(false);
    setAutomatic(sides => ({ ...sides, [color]: !sides[color] }));
    // Enabling this side takes over any single move already in flight.
    if (color === game().position.turn) setOnce(false);
    if (awaitingReply?.position.turn === color) awaitingReply = undefined;
  }

  function start(next: HistoryState) {
    trainer.close();
    // Keep the original board across retries and consecutive lines in one tool.
    if (!next.session || next.session.kind !== session()?.kind) {
      setPrevious({ history: history(), flipped: flipped() });
    }
    stopComputer();
    setHistory(next);
    setPuzzles(next.session?.kind === "puzzle");
    setOpeningsOpen(next.session?.kind === "opening");
  }

  function chooseSide(side: Color, fromHere: boolean) {
    const position = fromHere ? { line: line(), cursor: cursor() } : { line: [createGame()], cursor: 0 };
    start({ ...position, session: { kind: "opening", training: createTrainingLine(side) } });
    setFlipped(side === "black");
  }

  function loadLine(line: readonly Game[]) {
    start({ line, cursor: line.length - 1, session: { kind: "explore" } });
  }

  function restore() {
    const saved = previous();
    if (!saved) return;
    start(saved.history);
    setFlipped(saved.flipped);
  }

  function toggleOpenings() {
    if (openingsVisible()) return setOpeningsOpen(false);
    if (!editor.lock()) return;
    trainer.close();
    if (session()?.kind !== "opening") return chooseSide("white", true);
    stopComputer();
    setPuzzles(false);
    setOpeningsOpen(true);
  }

  function togglePuzzles() {
    const opening = !puzzlesVisible();
    if (!editor.lock()) return;
    trainer.close();
    setOpeningsOpen(false);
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

  function handleShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target !== document.body && !(event.target instanceof Node && main.contains(event.target))) return;
    if (event.target instanceof HTMLTextAreaElement) return;

    const key = event.key.toLowerCase();
    shortcuts.handleShortcut(event, key, promoting());
    if (event.defaultPrevented || editor.unlocked()) return;
    if (key === "s" && !promoting()) {
      if (!trainer.enabled() && !puzzlesVisible() && !openingsVisible()) return;
      event.preventDefault();
      if (event.repeat) return;
      if (trainer.enabled()) return batch(trainer.toggleTimer);
      return batch(puzzlesVisible() ? practice.startOrAdvance : openings.startOrAdvance);
    }
    if (!inPlayMode()) return;
    const previousMove = key === "," || key === "<";
    if (previousMove || key === "." || key === ">") {
      event.preventDefault();
      const index = cursor() + (previousMove ? -1 : 1);
      if (index >= 0 && index <= moveCount()) setCursor(index);
      return;
    }
    if (!event.repeat) keyboard.handleShortcut(event);
  }

  onMount(() => {
    document.addEventListener("keydown", handleShortcut);
    onCleanup(() => document.removeEventListener("keydown", handleShortcut));
  });

  function undo() {
    const before = game().beforeClaim;
    if (before) {
      stopComputer();
      setHistory({ ...history(), line: [...line().slice(0, cursor()), before] });
      return;
    }
    // Undo returns to the player's turn. Previous move always steps one ply.
    const count = openings.step()?.status === "play" || game().previous === awaitingReply ? 2 : 1;
    setCursor(Math.max(0, cursor() - count));
  }

  function play(move: Move) {
    if (!canPlay()) return false;
    const next = applyMove(game(), move);
    if (!next || !openings.accept(move)) return false;
    awaitingReply = automatic()[next.position.turn] ? next : undefined;
    record(next);
    return true;
  }

  createEffect(() => {
    if (!atEnd() || !inPlayMode() || promoting() || game().result) return;
    const move = openings.reply() ?? (puzzlesVisible() && practice.reply());
    if (!move) return;
    const timer = window.setTimeout(() => {
      const next = applyMove(game(), move);
      if (!next) throw new Error("Invalid practice reply.");
      record(next);
    }, 450);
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
    if (openings.step()?.status === "complete") {
      return color === activeOpening()?.side && <span class={styles.result} role="img" aria-label="Line complete">✓</span>;
    }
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
    <main ref={main} class={styles.game} aria-label="Chess">
      <div class={styles.table}>
        <span role="status" class={styles.spoken}>{inPlayMode() && status(game())}</span>
        {playerStrip(flipped() ? "white" : "black")}
        <Board config={props.config} game={game()} flipped={flipped()} coordinates={coordinates()} onMove={play}
          editor={editor.board()} training={trainer.board()} disabled={boardDisabled()}
          promotion={keyboard.promotion} preview={boardPreview()}
          openingHint={openings.hint()} />
        <div class={styles.lower}>
          {playerStrip(bottom())}
          <keyboard.Controls />
        </div>
      </div>
      <shortcuts.Panels inert={promoting()}>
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
          canNavigate={inPlayMode()} book={openingBook.book()} onOpen={openingBook.load} />
        <ToolPanel title="Explore" enabled={exploreOpen()} onToggle={() => setExploreOpen(!exploreOpen())}
          detail={<PanelSpinner />}>
          <openingBook.Status />
          <Show when={openingBook.book()} keyed>{book => (
            <OpeningExplorer book={book} game={game()} play={play} canPlay={canPlay()} preview={setPreviewMove}
              cursor={cursor()} last={moveCount()} go={setCursor} load={loadLine} canNavigate={inPlayMode()} />
          )}</Show>
        </ToolPanel>
        <ToolPanel title="Repertoire" enabled={openingsVisible()} onToggle={toggleOpenings} detail={<PanelSpinner />}>
          <openingBook.Status />
          <openings.Controls play={play} />
        </ToolPanel>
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
        <ToolPanel title="Puzzles" enabled={puzzlesVisible()} onToggle={togglePuzzles}
          detail={<Show when={puzzle()}>{puzzle => <small>Rating {puzzle().rating}</small>}</Show>}>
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
      </shortcuts.Panels>
    </main>
  );
}
