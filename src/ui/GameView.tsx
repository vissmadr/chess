import { batch, createEffect, createMemo, createSignal, onCleanup, onMount, Show } from "solid-js";

import { drillGame } from "../endgames/drills.ts";
import type { DrillSession } from "../endgames/drills.ts";
import type { Engines } from "../engines/types.ts";
import { createTrainingLine } from "../openings/training.ts";
import type { TrainingLine } from "../openings/training.ts";
import { applyMove, claimDraw, createGame, drawClaim, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { createAnalysis } from "./analysis/Analysis";
import type { AnalysisStep } from "./analysis/Analysis";
import { Evaluation } from "./evaluation/Evaluation";
import { drillAttempt, repertoireAttempt } from "./attempts";
import { Board } from "./board/Board";
import type { CoordinateMode } from "./board/canvas";
import type { BoardConfig } from "./board/config";
import { createComputer } from "./Computer";
import { createCoordinates } from "./Coordinates";
import { createEndGames } from "./EndGames";
import { createEditor } from "./Editor";
import { ErrorNotice } from "./ErrorNotice";
import { History } from "./History";
import { Icon } from "./Icon";
import { localPlay } from "./local-progress";
import type { Profile } from "./local-progress";
import { material } from "./material";
import { createMoveInput } from "./MoveInput";
import { createOpeningBook } from "./openings/OpeningBook";
import { OpeningExplorer } from "./openings/OpeningExplorer";
import { createOpenings } from "./openings/Openings";
import { PlayerStrip } from "./PlayerStrip";
import type { Solution } from "./puzzles/Practice";
import { createPractice } from "./puzzles/Practice";
import { createProgress } from "./progress";
import { createSettings } from "./Settings";
import { StatsPanel } from "./stats/Stats";
import { createPanelShortcuts, ToolPanel } from "./ToolPanel";
import type { Tool } from "./ToolPanel";
import styles from "./GameView.module.css";

function status(game: Game) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  if (game.checkedKing !== null) return "Check";
  return "";
}

const sessionTools = {
  opening: "Repertoire",
  puzzle: "Puzzles",
  program: "Programs",
  drill: "Endgames",
  explore: "Explore",
  analysis: "Analysis",
} as const;

type HistoryState = Readonly<{
  line: readonly Game[];
  cursor: number;
  session?:
    | { kind: "drill"; selection: DrillSession; finish: () => void }
    | { kind: "puzzle" | "program"; solution: Solution }
    | { kind: "opening"; training: TrainingLine; finish: () => void }
    | { kind: "analysis"; step: AnalysisStep }
    | { kind: "explore" };
}>;

export function GameView(props: { config: BoardConfig; profile: Profile | null | undefined; engines: Engines }) {
  let main!: HTMLElement;
  const shortcuts = createPanelShortcuts();
  const settings = createSettings(props.config, props.engines);
  const [history, setHistory] = createSignal<HistoryState & { played: boolean }>({
    line: [createGame()], cursor: 0, played: false,
  });
  const [previous, setPrevious] = createSignal<{ history: HistoryState; flipped: boolean }>();
  const line = createMemo(() => history().line);
  const moveCount = () => line().length - 1;
  const cursor = () => history().cursor;
  const atEnd = createMemo(() => cursor() === moveCount());
  const session = createMemo(() => history().session);
  const puzzle = createMemo(() => {
    const current = session();
    if (current?.kind === "puzzle" || current?.kind === "program") return current.solution;
  });
  const game = createMemo(() => {
    const current = line()[cursor()];
    if (!current) throw new Error("Missing board position.");
    return current;
  });
  const [tool, setTool] = createSignal<Tool>("Play");
  const [previewMove, setPreviewMove] = createSignal<Move>();
  const [gameFlipped, setFlipped] = createSignal(false);
  const [edgeCoordinates, setEdgeCoordinates] = createSignal(false);
  const [feedback, setFeedback] = createSignal<"success" | "failure">();
  const progress = createProgress(props.profile);
  const trainingCoordinates = () => tool() === "Coordinates";
  const trainer = createCoordinates(progress.save);
  const flipped = () => trainingCoordinates() ? trainer.side() === "black" : gameFlipped();
  const bottom = () => flipped() ? "black" : "white";
  const editor = createEditor(game, progress, position => start({ line: [position], cursor: 0 }));
  const inPlayMode = () => !editor.unlocked() && !trainingCoordinates();
  const puzzlesVisible = () => tool() === "Puzzles";
  const programsVisible = () => tool() === "Programs";
  const practice = createPractice(puzzle, line, cursor, puzzlesVisible, programsVisible, progress, puzzle => {
    const first = puzzle.line[0];
    const kind = puzzle.program ? "program" : "puzzle";
    start({ line: [first], cursor: 0, session: { kind, solution: puzzle } });
    setFlipped(first.position.turn === "black");
  });
  const openingsVisible = () => tool() === "Repertoire";
  const drillsVisible = () => tool() === "Endgames";
  const activeAnalysis = createMemo(() => {
    const current = session();
    if (tool() === "Analysis" && current?.kind === "analysis") return current.step;
  });
  const analysis = createAnalysis(() => settings.engine().evaluate, line, bottom, activeAnalysis, step => {
    start({ line: [step.item.game], cursor: 0, session: { kind: "analysis", step } });
    setFlipped(step.item.game.position.turn === "black");
  }, () => {
    restore();
    setTool("Analysis");
  });
  const practicing = () => !!activeAnalysis() || puzzlesVisible() || programsVisible() || openingsVisible() || drillsVisible();
  const endGame = createMemo(() => {
    const current = session();
    if (drillsVisible() && current?.kind === "drill") return current.selection;
  });
  const drills = createEndGames(settings.endgameSearch, endGame, game, selection => {
    const finish = drillAttempt(selection, progress.save);
    start({ line: [drillGame(selection)], cursor: 0, session: { kind: "drill", selection, finish } });
    setFlipped(false);
  }, atEnd, next => record(next, true), () => {
    const current = session();
    if (current?.kind === "drill") current.finish();
    setFeedback("success");
  });
  const activeDrill = drills.active;
  const opponentTurn = () => !!activeDrill() && game().position.turn === "black";
  const openingBook = createOpeningBook();
  const activeOpening = createMemo(() => {
    const current = session();
    if (openingsVisible() && current?.kind === "opening") return current.training;
  });
  const openings = createOpenings(openingBook.book, game, activeOpening, atEnd, chooseSide);
  const boardInput = createMemo(() => {
    if (trainingCoordinates()) return trainer.canAnswer() ? "enabled" : "disabled";
    if (editor.unlocked()) return "enabled";
    if (activeAnalysis() && (cursor() || analysis.solved())) return "disabled";
    if (drillsVisible() && !activeDrill()) return "disabled";
    if (game().result || drills.result() || (activeOpening() && openingBook.book() === undefined)) return "disabled";
    if (opponentTurn() || scheduledReply()) return "select";
    return "enabled";
  });
  function boardAction() {
    if (openings.complete()) return openings.startOrAdvance;
    if (drills.result() === "Complete") return drills.advance;
    return practice.boardAction();
  }

  const canPlay = () => inPlayMode() && boardInput() === "enabled";
  const keyboard = createMoveInput(game,
    () => inPlayMode() && (!game().result || practicing()),
    () => boardInput() === "disabled",
    () => boardInput() === "select", flipped, play);
  const promoting = () => !!keyboard.promotion.pending();
  const boardPreview = createMemo(() => {
    if (!trainingCoordinates()) return keyboard.preview() ?? drills.hintMove() ?? previewMove();
  });
  const computer = createComputer(settings.playSearch, game,
    () => tool() === "Play" && !promoting() && !!game().moves.length,
    next => record(next, true));
  const players = createMemo(() => material(game()));
  const claim = createMemo(() => {
    if (activeDrill()) return opponentTurn() ? null : drawClaim(game());
    return tool() === "Play" ? drawClaim(game()) : null;
  });

  function flip() {
    if (trainingCoordinates()) return trainer.flip();
    setFlipped(value => !value);
  }

  function coordinates(): CoordinateMode {
    if (trainingCoordinates() && trainer.largeCoordinates()) return "all";
    return edgeCoordinates() ? "edges" : "none";
  }

  function start(next: HistoryState) {
    // Keep the original board across retries and consecutive lines in one tool.
    if (!next.session || next.session.kind !== session()?.kind) {
      setPrevious({ history: history(), flipped: flipped() });
    }
    navigate(next);
    setTool(next.session ? sessionTools[next.session.kind] : "Play");
  }

  function chooseSide(side: Color, mode: "here" | "new" | "next") {
    const book = openingBook.book();
    const variation = mode === "next" && book
      ? activeOpening()?.nextVariation(book, line().slice(0, cursor() + 1))
      : undefined;
    const training = createTrainingLine(side, mode === "here" ? line() : variation ?? [createGame()]);
    const position = { line: training.history, cursor: mode === "here" ? cursor() : training.history.length - 1 };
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

  function selectTool(next: Tool) {
    if (next === tool()) return;
    batch(() => {
      if (editor.unlocked()) editor.close();
      if (tool() === "Play" || drillsVisible()) computer.stop();
      if (next === "Editor") editor.open();
      if (next === "Evaluation") void openingBook.load();
      if (next === "Repertoire" && session()?.kind !== "opening") return chooseSide("white", "here");
      setTool(next);
    });
  }

  function practiceResult() {
    if (practice.solved() || openings.complete()) return "success";
    if (practice.offSolution()) return "failure";
    if (drills.result() === "Complete") return "success";
    if (drills.result() === "Try again") return "failure";
  }

  // Remember the reply before switching to Play pauses the active tool.
  let undoReply = false;

  function record(next: Game, engine = false) {
    const previousResult = practiceResult();
    const index = cursor() + (next.beforeClaim ? 0 : 1);
    const current = session();
    if (!next.beforeClaim && current?.kind === "opening") current.training.remember(next);
    setHistory({ ...history(), line: [...line().slice(0, index), next], cursor: index, played: !next.beforeClaim });
    if (current?.kind === "opening" && !engine && !next.beforeClaim && openings.complete()) {
      current.finish();
    }
    undoReply = computer.replied() || (engine && !!activeDrill()) || openings.step()?.status === "play";
    const result = previousResult ? undefined : practiceResult();
    void settings.sounds()?.play(next);
    setFeedback(result);
    if (!result) return;
    if (current?.kind === "drill" && result === "success") current.finish();
    if (!engine) practice.solution()?.attempt?.record(result);
  }

  function navigate(next: HistoryState) {
    computer.stop();
    undoReply = false;
    keyboard.clear();
    setFeedback(undefined);
    setHistory({ ...next, played: false });
  }

  function setCursor(index: number) {
    navigate({ ...history(), cursor: index });
  }

  const advance: Partial<Record<Tool, () => void>> = {
    Coordinates: trainer.toggleTimer,
    Endgames: drills.advance,
    Puzzles: practice.startOrAdvance,
    Programs: practice.startOrAdvance,
    Repertoire: openings.startOrAdvance,
    Analysis: analysis.shortcut,
  };
  const retry: Partial<Record<Tool, () => void>> = {
    Endgames: drills.retry,
    Puzzles: practice.retry,
    Programs: practice.retry,
  };

  function handleShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.target !== document.body && !(event.target instanceof Node && main.contains(event.target))) return;
    if (editor.unlocked() && event.target instanceof HTMLInputElement && event.target.type === "text") return;
    if (event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;

    const key = event.key.toLowerCase();
    if (key === "r" && event.shiftKey && !promoting()) {
      event.preventDefault();
      if (!event.repeat) location.reload();
      return;
    }
    if (!promoting()) shortcuts.handleShortcut(event);
    if (event.defaultPrevented || editor.unlocked()) return;
    if (key === "s" && !promoting()) {
      const action = (event.shiftKey ? retry : advance)[tool()];
      if (!action) return;
      event.preventDefault();
      if (!event.repeat) batch(action);
      return;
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
    const count = undoReply ? 2 : 1;
    setCursor(Math.max(0, cursor() - count));
  }

  function play(move: Move) {
    if (!canPlay()) return false;
    const next = applyMove(game(), move);
    if (!next) return false;
    if (!openings.accept(move)) return false;
    keyboard.clear();
    const answer = analysis.answer(next);
    if (answer === "failure") {
      setFeedback(answer);
      return false;
    }
    computer.manualMove(next);
    record(next);
    if (answer) setFeedback(answer);
    return true;
  }

  function scheduledReply() {
    if (!atEnd() || game().result) return;
    return openings.reply() ?? practice.reply();
  }

  createEffect(() => {
    if (promoting()) return;
    const move = scheduledReply();
    if (!move) return;
    const timer = window.setTimeout(() => {
      const next = applyMove(game(), move);
      if (!next) throw new Error("Invalid practice reply.");
      record(next);
    }, 450);
    onCleanup(() => window.clearTimeout(timer));
  });

  function LineHistory() {
    return <History line={line()} cursor={cursor()} go={setCursor} />;
  }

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

  function completedSide() {
    if (openings.complete()) return activeOpening()?.side;
    if (!game().result && drills.result() === "Complete") return "white";
  }

  function playerStrip(color: Color) {
    return (
      <PlayerStrip color={color} game={game()} players={players()} playing={inPlayMode()}
        completed={completedSide()} bot={computer.automatic()[color]}
        canToggle={computer.canRequest()} onToggle={() => computer.toggleSide(color)}>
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
      </PlayerStrip>
    );
  }

  return (
    <main ref={main} class={styles.game} aria-label="Chess"
      style={{ "--piece-brightness": settings.pieceBrightness() + "%" }}>
      <div class={styles.table}>
        <span role="status" class={styles.spoken}>{inPlayMode() && status(game())}</span>
        {playerStrip(flipped() ? "white" : "black")}
        <Board tilt={settings.boardTilt()} on3DFailure={settings.fallback}
          config={settings.config()} pieceBrightness={settings.pieceBrightness()} pieceSize={settings.pieceSize()}
          game={game()} flipped={flipped()} coordinates={coordinates()} onMove={play}
          played={history().played} input={boardAction() ?? boardInput()} editor={editor.board()}
          training={trainingCoordinates() ? trainer.board() : undefined}
          promotion={keyboard.promotion} preview={boardPreview()}
          openingHint={openings.hint()} feedback={feedback()} />
        <div class={styles.lower}>
          {playerStrip(bottom())}
          <keyboard.Controls />
        </div>
      </div>
      <shortcuts.Panels inert={promoting()} selected={tool()} select={selectTool}
        programs={!!progress.profile} progress={
        <Show when={localPlay()}>
          <aside class={styles.progress} aria-label="Training progress">
            <StatsPanel progress={progress} />
          </aside>
        </Show>
      }>
        <ToolPanel title="Editor">
          <editor.Controls />
        </ToolPanel>
        <ToolPanel title="Play">
          <computer.Controls />
          <ClaimDraw />
          <LineHistory />
          <div class={styles.row}>
            <button disabled={!cursor() && !game().beforeClaim} onClick={undo}><Icon name="undo" /> Undo</button>
            <Show when={previous()}><button onClick={restore}>Previous board</button></Show>
          </div>
        </ToolPanel>
        <ToolPanel title="Puzzles">
          <practice.Controls />
          <practice.PuzzleControls />
          <Show when={practice.solution() && !practice.filtering()}><LineHistory /></Show>
        </ToolPanel>
        <Show when={progress.profile}>
          <ToolPanel title="Programs">
            <practice.Controls />
            <practice.ProgramControls />
          </ToolPanel>
        </Show>
        <ToolPanel title="Endgames">
          <div class={styles.stack} aria-busy={drills.searching()}>
            <drills.Controls />
            <Show when={activeDrill()}>
              <ClaimDraw />
              <Show when={drills.unavailable()}>
                <ErrorNotice message="Computer unavailable." action={{ label: "Retry search", run: drills.retrySearch }} />
              </Show>
            </Show>
          </div>
          <Show when={activeDrill()}><LineHistory /></Show>
        </ToolPanel>
        <Show when={(openingsVisible() || tool() === "Explore") && openingBook.book() === null}>
          <ErrorNotice message="Openings unavailable." action={{ label: "Retry loading openings", run: openingBook.load }} />
        </Show>
        <ToolPanel title="Repertoire">
          <openingBook.Status />
          <openings.Controls play={play} />
          <LineHistory />
        </ToolPanel>
        <ToolPanel title="Coordinates">
          <trainer.Controls />
        </ToolPanel>
        <ToolPanel title="Explore">
          <openingBook.Status />
          <Show when={openingBook.book()} keyed>{book => (
            <OpeningExplorer book={book} game={game()} play={play} canPlay={canPlay()} preview={setPreviewMove}
              cursor={cursor()} last={moveCount()} go={setCursor} load={loadLine} />
          )}</Show>
        </ToolPanel>
        <Evaluation line={line()} cursor={cursor()} go={setCursor} evaluate={settings.engine().evaluate}
          milliseconds={settings.milliseconds()} book={openingBook.book()} />
        <analysis.Panel />
        <settings.Panel />
        <Show when={settings.unavailable()}>
          <ErrorNotice message="3D board unavailable. Switched to 2D." />
        </Show>
      </shortcuts.Panels>
      <Show when={settings.nightLight() > 0}>
        <div class={styles.nightLight} aria-hidden="true" style={{ opacity: settings.nightLight() / 100 }} />
      </Show>
    </main>
  );
}
