import { batch, createEffect, createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";

import { drillGame } from "../drills.ts";
import type { DrillSession } from "../drills.ts";
import type { ComputerOptions } from "../engines/types.ts";
import { createTrainingLine } from "../openings/training.ts";
import type { TrainingLine } from "../openings/training.ts";
import { applyMove, claimDraw, createGame, drawClaim, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { Analysis } from "./Analysis";
import { drillAttempt, repertoireAttempt } from "./attempts";
import { Board } from "./Board";
import type { CoordinateMode } from "./board-canvas";
import type { BoardConfig } from "./board-config";
import { createComputer } from "./Computer";
import { createCoordinates } from "./Coordinates";
import { createDrills } from "./Drills";
import { createEditor } from "./Editor";
import { Evaluation } from "./Evaluation";
import { History } from "./History";
import { Icon, PieceIcon } from "./Icon";
import type { Profile } from "./local-progress";
import { material } from "./material";
import { createMoveInput } from "./MoveInput";
import { createOpeningBook } from "./OpeningBook";
import { OpeningExplorer } from "./OpeningExplorer";
import { createOpenings } from "./Openings";
import { describe } from "./piece-art";
import type { Solution } from "./Practice";
import { createPractice } from "./Practice";
import { createProgress } from "./Stats";
import { createPanelShortcuts, PanelSpinner, ToolPanel } from "./ToolPanel";
import styles from "./GameView.module.css";

function status(game: Game) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  if (game.checkedKing !== null) return "Check";
  return "";
}

type PracticePanel = "opening" | "puzzle" | "drill";

type HistoryState = Readonly<{
  line: readonly Game[];
  cursor: number;
  session?:
    | { kind: "drill"; selection: DrillSession; finish: (complete: boolean) => void }
    | { kind: "puzzle"; solution: Solution }
    | { kind: "opening"; training: TrainingLine; finish: () => void }
    | { kind: "explore" };
}>;

export function GameView(props: { config: BoardConfig; profile: Profile | null | undefined; computerOptions: ComputerOptions }) {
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
  const [movesOpen, setMovesOpen] = createSignal(false);
  const [previewMove, setPreviewMove] = createSignal<Move>();
  const [flipped, setFlipped] = createSignal(false);
  const [edgeCoordinates, setEdgeCoordinates] = createSignal(false);
  const [exploreOpen, setExploreOpen] = createSignal(false);
  const [practicePanel, setPracticePanel] = createSignal<PracticePanel>();
  const [feedback, setFeedback] = createSignal<"success" | "failure">();
  const progress = createProgress(props.profile);
  const bottom = () => flipped() ? "black" : "white";
  const trainer = createCoordinates(bottom, progress.save);
  const editor = createEditor(game, position => start({ line: [position], cursor: 0 }));
  const inPlayMode = () => !editor.unlocked() && !trainer.enabled();
  const puzzlesVisible = () => practicePanel() === "puzzle" && inPlayMode();
  const practice = createPractice(puzzle, line, cursor, puzzlesVisible, progress, puzzle => {
    const first = puzzle.line[0];
    if (!first) throw new Error("Missing puzzle position.");
    start({ line: [first], cursor: 0, session: { kind: "puzzle", solution: puzzle } });
    setFlipped(first.position.turn === "black");
  });
  const openingsVisible = () => practicePanel() === "opening" && inPlayMode();
  const drillsVisible = () => practicePanel() === "drill" && inPlayMode();
  const activeDrill = createMemo(() => {
    const current = session();
    if (drillsVisible() && current?.kind === "drill") return current.selection;
  });
  const drills = createDrills(activeDrill, game, selection => {
    const finish = drillAttempt(selection, progress.save);
    start({ line: [drillGame(selection)], cursor: 0, session: { kind: "drill", selection, finish } });
    setFlipped(selection.side === "black");
  });

  function isDrillOpponent(color: Color) {
    const drill = activeDrill();
    return !!drill && drill.side !== color;
  }

  const opponentTurn = () => isDrillOpponent(game().position.turn);
  const openingBook = createOpeningBook();
  const activeOpening = createMemo(() => {
    const current = session();
    if (openingsVisible() && current?.kind === "opening") return current.training;
  });
  const openings = createOpenings(openingBook.book, game, activeOpening, atEnd, chooseSide);
  const waitingForOpening = () => !!activeOpening() && (openingBook.book() === undefined || !!openings.reply());
  const waiting = () => opponentTurn() || waitingForOpening();
  const canPlay = () => inPlayMode() && !waiting();
  const keyboard = createMoveInput(game,
    () => !shortcuts.active() && inPlayMode() && (!game().result || !!practicePanel()),
    () => waiting() || !!game().result, flipped, play);
  const promoting = () => !!keyboard.promotion.pending();
  const boardPreview = createMemo(() => trainer.enabled() ? undefined : keyboard.preview() ?? previewMove());
  const boardDisabled = () => trainer.enabled() ? !trainer.canAnswer() : !editor.unlocked() && (waiting() || !!game().result);
  const computer = createComputer(props.computerOptions, game,
    () => !promoting() && !trainer.enabled() && !!editor.preview()?.moves.length,
    () => opponentTurn() && atEnd(), prepareComputer, next => record(next, true));
  const players = createMemo(() => material(game()));
  const claim = createMemo(() => {
    if (activeDrill()) return opponentTurn() ? null : drawClaim(game());
    return movesOpen() && inPlayMode() ? drawClaim(game()) : null;
  });

  function flip() {
    setFlipped(value => !value);
    trainer.flipped();
  }

  function coordinates(): CoordinateMode {
    if (trainer.enabled() && trainer.largeCoordinates()) return "all";
    return edgeCoordinates() ? "edges" : "none";
  }

  function prepareComputer() {
    if (!editor.lock()) return false;
    if (activeOpening() || activeDrill()) setPracticePanel(undefined);
    practice.setGuided(false);
    return true;
  }

  function start(next: HistoryState) {
    trainer.close();
    // Keep the original board across retries and consecutive lines in one tool.
    if (!next.session || next.session.kind !== session()?.kind) {
      setPrevious({ history: history(), flipped: flipped() });
    }
    navigate(next);
    const tool = next.session?.kind;
    setPracticePanel(tool === "explore" ? undefined : tool);
  }

  function chooseSide(side: Color, fromHere: boolean) {
    const position = fromHere ? { line: line(), cursor: cursor() } : { line: [createGame()], cursor: 0 };
    const training = createTrainingLine(side, position.line);
    const finish = repertoireAttempt(side, progress.save);
    start({ ...position, session: { kind: "opening", training, finish } });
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

  function togglePractice(panel: PracticePanel) {
    if (inPlayMode() && practicePanel() === panel) return setPracticePanel(undefined);
    if (!editor.lock()) return;
    trainer.close();
    if (panel === "opening") {
      if (session()?.kind !== "opening") return chooseSide("white", true);
      computer.stop();
    }
    if (panel === "drill" && session()?.kind === "drill") computer.stop();
    setPracticePanel(panel);
  }

  function toggleEditor() {
    if (editor.unlocked()) {
      editor.close();
      return;
    }
    trainer.close();
    computer.stop();
    editor.open();
  }

  function toggleCoordinates() {
    if (trainer.enabled()) return trainer.close();
    if (!editor.lock()) return;
    computer.stop();
    trainer.open();
  }

  function practiceResult() {
    if (puzzlesVisible()) {
      if (practice.solved()) return "success";
      if (practice.offSolution()) return "failure";
    }
    if (drills.result() === "Complete") return "success";
    if (drills.result() === "Try again") return "failure";
  }

  function record(next: Game, engine = false) {
    const previousResult = practiceResult();
    const index = cursor() + (next.beforeClaim ? 0 : 1);
    const current = session();
    if (!next.beforeClaim && current?.kind === "opening") current.training.remember(next);
    setHistory({ ...history(), line: [...line().slice(0, index), next], cursor: index });
    if (current?.kind === "opening" && !engine && !next.beforeClaim && openings.step()?.status === "complete") {
      current.finish();
    }
    const result = previousResult ? undefined : practiceResult();
    setFeedback(result);
    if (!result) return;
    if (current?.kind === "drill") current.finish(result === "success");
    if (current?.kind === "puzzle" && !engine) current.solution.attempt?.record(result);
  }

  function navigate(next: HistoryState) {
    computer.stop();
    setFeedback(undefined);
    setHistory(next);
  }

  function setCursor(index: number) {
    navigate({ ...history(), cursor: index });
  }

  function handleShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target !== document.body && !(event.target instanceof Node && main.contains(event.target))) return;
    if (event.target instanceof HTMLTextAreaElement) return;

    const key = event.key.toLowerCase();
    if (key === "r" && event.shiftKey && !promoting()) {
      event.preventDefault();
      if (!event.repeat) location.reload();
      return;
    }
    shortcuts.handleShortcut(event, key, promoting());
    if (event.defaultPrevented || editor.unlocked()) return;
    if (key === "s" && !promoting()) {
      if (!trainer.enabled() && !practicePanel()) return;
      event.preventDefault();
      if (event.repeat) return;
      if (event.shiftKey) {
        if (drillsVisible()) return batch(drills.retry);
        if (puzzlesVisible()) return batch(practice.retry);
        return;
      }
      if (trainer.enabled()) return batch(trainer.toggleTimer);
      if (drillsVisible()) return batch(drills.startOrAdvance);
      return batch(puzzlesVisible() ? practice.startOrAdvance : openings.startOrAdvance);
    }
    if (!inPlayMode()) return;
    const previousMove = key === "," || key === "<";
    if (previousMove || key === "." || key === ">") {
      event.preventDefault();
      if (promoting()) return;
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
      navigate({ ...history(), line: [...line().slice(0, cursor()), before] });
      return;
    }
    // Undo returns to the player's turn. Previous move always steps one ply.
    const receivedReply = openings.step()?.status === "play" || computer.replied()
      || activeDrill()?.side === game().position.turn;
    const count = receivedReply ? 2 : 1;
    setCursor(Math.max(0, cursor() - count));
  }

  function play(move: Move) {
    if (!canPlay()) return false;
    const next = applyMove(game(), move);
    if (!next) return false;
    if (!openings.accept(move)) {
      setPreviewMove(undefined);
      return false;
    }
    computer.manualMove(next);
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

  function ClaimDraw() {
    return (
      <Show when={claim()}>{available => (
        <button onClick={() => {
          const drawn = claimDraw(game());
          if (drawn) record(drawn);
        }}>
          Claim draw
          <Show when={available().intended}>{move => " with " + notation(game(), move())}</Show>
        </button>
      )}</Show>
    );
  }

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
          openingHint={openings.hint()} feedback={feedback()} />
        <div class={styles.lower}>
          {playerStrip(bottom())}
          <keyboard.Controls />
        </div>
      </div>
      <shortcuts.Panels inert={promoting()} progress={
        <Show when={progress.local}>
          <aside class={styles.progress} aria-label="Training progress">
            <practice.ProgramReport />
            <progress.Panel />
          </aside>
        </Show>
      }>
        <ToolPanel title="Editor" enabled={editor.unlocked()} onToggle={toggleEditor}>
          <editor.Controls />
        </ToolPanel>
        <computer.Panel />
        <ToolPanel title="Puzzles" enabled={puzzlesVisible()} onToggle={() => togglePractice("puzzle")}
          detail={<Show when={practice.solution()}>{puzzle => <small>Rating {puzzle().rating}</small>}</Show>}>
          <practice.Controls stopAI={computer.stop} />
        </ToolPanel>
        <ToolPanel title="Drills" enabled={drillsVisible()} onToggle={() => togglePractice("drill")} detail={<PanelSpinner />}>
          <div class={styles.stack} aria-busy={opponentTurn() && computer.searching()}>
            <drills.Controls />
            <Show when={activeDrill()}>
              <ClaimDraw />
              <Show when={computer.failed()}>
                <span class={styles.spoken} role="alert">Computer unavailable</span>
                <button class={styles.errorBorder} onClick={computer.retry}>Retry computer move</button>
              </Show>
            </Show>
            <computer.Difficulty />
          </div>
        </ToolPanel>
        <ToolPanel title="Repertoire" enabled={openingsVisible()} onToggle={() => togglePractice("opening")} detail={<PanelSpinner />}>
          <openingBook.Status />
          <openings.Controls play={play} />
        </ToolPanel>
        <ToolPanel title="Coordinates" enabled={trainer.enabled()} onToggle={toggleCoordinates}>
          <trainer.Controls />
        </ToolPanel>
        <Evaluation game={editor.preview()} analyze={props.computerOptions.analyze}
          play={play} canPlay={canPlay()} preview={setPreviewMove} />
        <ToolPanel title="Explore" enabled={exploreOpen()} onToggle={() => setExploreOpen(!exploreOpen())}
          detail={<PanelSpinner />}>
          <openingBook.Status />
          <Show when={openingBook.book()} keyed>{book => (
            <OpeningExplorer book={book} game={game()} play={play} canPlay={canPlay()} preview={setPreviewMove}
              cursor={cursor()} last={moveCount()} go={setCursor} load={loadLine} canNavigate={inPlayMode()} />
          )}</Show>
        </ToolPanel>
        <Analysis line={line()} cursor={cursor()} go={setCursor} analyze={props.computerOptions.analyze}
          canNavigate={inPlayMode()} book={openingBook.book()} onOpen={openingBook.load} />
        <ToolPanel title="Moves" enabled={movesOpen()} onToggle={() => setMovesOpen(!movesOpen())}>
          <section class={styles.stack} aria-label="Game controls" inert={!inPlayMode()}>
            <Show when={!activeDrill()}><ClaimDraw /></Show>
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
