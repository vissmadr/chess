import { batch, createEffect, createMemo, createSignal, onCleanup, onMount, Show } from "solid-js";

import { drillGame } from "../endgames/drills.ts";
import type { Engines } from "../engines/types.ts";
import { createTrainingLine } from "../openings/training.ts";
import { applyMove, claimDraw, claimedDraw, createGame, drawClaim, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import type { EvaluatedPosition } from "./evaluation/game-evaluation";
import { Evaluation } from "./evaluation/Evaluation";
import { drillAttempt, repertoireAttempt } from "./attempts";
import { Board } from "./board/Board";
import type { CoordinateMode } from "./board/canvas";
import type { BoardConfig } from "./board/config";
import { createComputer } from "./computer";
import { createCoordinates } from "./Coordinates";
import { createEndGames } from "./EndGames";
import { createEditor } from "./Editor";
import { ErrorNotice } from "./ErrorNotice";
import { canMakeMain, changeVariation, type HistoryState } from "./game-history";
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
import { createPractice } from "./puzzles/Practice";
import { createProgress, initialTab } from "./progress";
import { createSettings } from "./Settings";
import { StatsPanel } from "./stats/Stats";
import { createPanelShortcuts, ToolPanel } from "./ToolPanel";
import { isTool, type Tool } from "../tools.ts";
import { hotkeyCommand, hotkeyName, shortcutTitle, type Command, type VariationCommand } from "./hotkeys";
import styles from "./GameView.module.css";

function status(game: Game) {
  const { turn } = game.position;
  if (game.result === "Checkmate") return `Checkmate · ${turn === "white" ? "Black" : "White"} wins`;
  if (game.result) return "Draw · " + game.result;
  if (game.checkedKing !== null) return "Check";
  return "";
}

export function GameView(props: { config: BoardConfig; profile: Profile | null | undefined; engines: Engines }) {
  let main!: HTMLElement;
  const settings = createSettings(props.config, props.engines);
  const [history, setHistory] = createSignal<HistoryState & { played: boolean }>({
    line: [createGame()], cursor: 0, played: false,
  });
  const other = createMemo(() => history().other);
  const inVariation = () => other()?.kind === "main";
  const line = createMemo(() => history().line);
  const moveCount = () => line().length - 1;
  const cursor = () => history().cursor;
  const atEnd = createMemo(() => cursor() === moveCount());
  const session = createMemo(() => history().session);
  const puzzle = createMemo(() => {
    const current = session();
    if (current?.kind === "puzzle") return current.solution;
  });
  function gameAt(index: number) {
    const current = line()[index];
    if (!current) throw new Error("Missing board position.");
    return current;
  }
  const game = createMemo(() => gameAt(cursor()));
  const [tool, setTool] = createSignal<Tool>("Settings");
  const shortcut = (command: Command) => settings.hotkeys()[command] ?? undefined;
  const shortcuts = createPanelShortcuts(shortcut, selectTool);
  const [moveGrade, setMoveGrade] = createSignal<EvaluatedPosition["quality"]>();
  const [previewMove, setPreviewMove] = createSignal<Move>();
  const [gameFlipped, setFlipped] = createSignal(false);
  const [edgeCoordinates, setEdgeCoordinates] = createSignal(false);
  const [feedback, setFeedback] = createSignal<"success" | "failure">();
  const progress = createProgress(props.profile);
  const trainingCoordinates = () => tool() === "Coordinates";
  const trainer = createCoordinates(progress.save);
  const coordinateBoard = createMemo(() => trainingCoordinates() ? trainer.board() : undefined);
  const flipped = () => trainingCoordinates() ? trainer.side() === "black" : gameFlipped();
  const bottom = () => flipped() ? "black" : "white";
  const editor = createEditor(game);
  const inPlayMode = () => !editor.unlocked() && !trainingCoordinates();
  const puzzlesVisible = () => tool() === "Puzzles";
  const programsVisible = () => tool() === "Programs";
  const practice = createPractice(puzzle, line, cursor, puzzlesVisible, programsVisible, progress, puzzle => {
    const first = puzzle.line[0];
    navigate({ line: [first], cursor: 0, session: { kind: "puzzle", solution: puzzle } });
    setFlipped(first.position.turn === "black");
  });
  const openingsVisible = () => tool() === "Repertoire";
  const drillsVisible = () => tool() === "Endgames";
  const practicing = () => puzzlesVisible() || programsVisible() || openingsVisible() || drillsVisible();
  const endGame = createMemo(() => {
    const current = session();
    if (drillsVisible() && current?.kind === "drill") return current.selection;
  });
  const drills = createEndGames(settings.endgameSearch, endGame, game, selection => {
    const finish = drillAttempt(selection, progress.save);
    navigate({ line: [drillGame(selection)], cursor: 0, session: { kind: "drill", selection, finish } });
    setFlipped(false);
  }, atEnd, next => record(next, true), result => {
    if (result === "Try again") return setFeedback("failure");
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
  const computer = createComputer(settings.playSearch, game, atEnd,
    () => tool() === "Evaluation" && !promoting() && !!game().moves.length,
    () => canPlay() && !practicing() && !promoting(),
    next => record(next, true));
  const players = createMemo(() => material(game(), gameAt(0)));

  function flip() {
    if (trainingCoordinates()) return trainer.flip();
    setFlipped(value => !value);
  }

  function coordinates(): CoordinateMode {
    if (trainingCoordinates() && trainer.largeCoordinates()) return "all";
    return edgeCoordinates() ? "edges" : "none";
  }

  function chooseSide(side: Color, mode: "here" | "new" | "next") {
    const book = openingBook.book();
    const variation = mode === "next" && book
      ? activeOpening()?.nextVariation(book, line().slice(0, cursor() + 1))
      : undefined;
    const training = createTrainingLine(side, mode === "here" ? line() : variation ?? [createGame()]);
    const position = mode === "here" ? history() : { line: training.history, cursor: training.history.length - 1 };
    const finish = repertoireAttempt(side, progress.save);
    navigate({ ...position, session: { kind: "opening", training, finish } });
    setFlipped(side === "black");
  }

  function loadLine(line: readonly Game[]) {
    navigate({ line, cursor: line.length - 1 });
  }

  function selectTool(next: Tool, restore = false) {
    if (next === tool()) return;
    batch(() => {
      computer.stop();
      if (inVariation()) navigate(changeVariation(history(), "Toggle variation"));
      if (editor.unlocked()) {
        const edited = editor.close();
        if (edited) loadLine(edited);
      }
      if (next === "Editor") editor.open(line().slice(0, cursor() + 1));
      if (next === "Repertoire" && session()?.kind !== "opening") chooseSide("white", "here");
      setTool(next);
      if (!restore) progress.saveTab(next);
    });
  }

  function practiceResult() {
    if (practice.solved() || openings.complete()) return "success";
    if (practice.offSolution()) return "failure";
    if (drills.result() === "Complete") return "success";
    if (drills.result() === "Try again") return "failure";
  }

  function record(next: Game, engine = false) {
    const previousResult = practiceResult();
    const played = !claimedDraw(next);
    const index = played ? cursor() + 1 : cursor();
    const current = session();
    if (played && current?.kind === "opening") current.training.remember(next);
    setHistory({ ...history(), line: [...line().slice(0, index), next], cursor: index, played });
    if (current?.kind === "opening" && !engine && played && openings.complete()) {
      current.finish();
    }
    const result = previousResult ? undefined : practiceResult();
    void settings.sounds()?.play(next);
    setFeedback(result);
    if (!result) return;
    if (current?.kind === "drill" && result === "success") current.finish();
    if (!engine) practice.solution()?.attempt?.record(result);
  }

  function navigate(next: HistoryState) {
    keyboard.clear();
    setFeedback(undefined);
    setHistory({ ...next, played: false });
  }

  function setCursor(index: number) {
    navigate({ ...history(), cursor: index });
  }

  function runVariation(command: VariationCommand) {
    if (tool() !== "Evaluation" || promoting()) return;
    const next = changeVariation(history(), command);
    if (next === history()) return;
    batch(() => {
      computer.stop();
      navigate(next);
    });
  }

  const advance: Partial<Record<Tool, () => void>> = {
    Coordinates: trainer.toggleTimer,
    Endgames: drills.advance,
    Puzzles: practice.startOrAdvance,
    Programs: practice.startOrAdvance,
    Repertoire: openings.startOrAdvance,
  };
  const retry: Partial<Record<Tool, () => void>> = {
    Endgames: drills.retry,
    Puzzles: practice.retry,
    Programs: practice.retry,
  };

  function handleShortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.isComposing || event.getModifierState("AltGraph")) return;
    const target = event.target;
    if (target !== document.body && !(target instanceof Node && main.contains(target))) return;
    if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return;
    if (target instanceof HTMLElement && target.isContentEditable) return;
    const typing = target instanceof HTMLInputElement && target.type !== "range" && target.type !== "checkbox";
    if (typing && !keyboard.isMoveField(target)) return;
    if (event.key === " " && (target instanceof HTMLButtonElement || (target instanceof HTMLInputElement && !typing))) return;

    const command = hotkeyCommand(settings.hotkeys(), hotkeyName(event), typing);
    if (isTool(command)) {
      if (promoting()) return;
      event.preventDefault();
      if (!event.repeat) shortcuts.open(command);
      return;
    }
    if (event.key === "Escape" || command === "Toggle move input" || command === "Confirm") {
      if (inPlayMode() && !event.repeat) keyboard.handleShortcut(event, command);
      return;
    }
    if (!command || promoting()) return;
    if (command === "Reload") {
      event.preventDefault();
      if (!event.repeat) location.reload();
      return;
    }
    if (editor.unlocked()) return;
    if (command === "Start / Advance" || command === "Retry") {
      const action = (command === "Retry" ? retry : advance)[tool()];
      if (!action || (programsVisible() && !progress.profile)) return;
      event.preventDefault();
      if (!event.repeat) batch(action);
      return;
    }
    if (!inPlayMode()) return;
    event.preventDefault();
    if (command === "Toggle variation" || command === "Discard variation" || command === "Make main line") {
      if (!event.repeat) runVariation(command);
      return;
    }
    if (command === "Play best move") {
      if (!event.repeat) void computer.playOnce(settings.endgameSearch());
      return;
    }
    const index = cursor() + (command === "Previous move" ? -1 : 1);
    if (index >= 0 && index <= moveCount()) setCursor(index);
  }

  onMount(() => {
    document.addEventListener("keydown", handleShortcut);
    onCleanup(() => document.removeEventListener("keydown", handleShortcut));
  });

  function play(move: Move) {
    if (!canPlay()) return false;
    const next = applyMove(game(), move);
    if (!next) return false;
    if (!openings.accept(move)) return false;
    keyboard.clear();
    record(next);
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

  selectTool(initialTab(props.profile), true);

  function LineHistory() {
    return <History line={line()} cursor={cursor()} go={setCursor} />;
  }

  function ClaimDraw() {
    const claim = createMemo(() => opponentTurn() || drills.result() ? null : drawClaim(game()));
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

  function VariationControls() {
    const label = () => inVariation() ? "Show main line" : other() ? "Resume variation" : "Start variation";
    return (
      <div class={styles.variation} inert={promoting()} data-saved={!!other()}>
        <Show when={inVariation()}>
          <button disabled={!canMakeMain(history())} aria-label="Make main line" aria-keyshortcuts={shortcut("Make main line")}
            title={shortcutTitle("Make main line", shortcut("Make main line"))}
            onClick={() => runVariation("Make main line")}>
            <Icon name="accept" /><span>Make main</span>
          </button>
        </Show>
        <Show when={other()}>
          <button class={styles.discard} aria-label="Discard variation" aria-keyshortcuts={shortcut("Discard variation")}
            title={shortcutTitle("Discard variation", shortcut("Discard variation"))}
            onClick={() => runVariation("Discard variation")}>
            <Icon name="cancel" /><span>Discard</span>
          </button>
        </Show>
        <button class={styles.toggle} aria-pressed={inVariation()} aria-label={label()} aria-keyshortcuts={shortcut("Toggle variation")}
          title={shortcutTitle(label(), shortcut("Toggle variation"))} onClick={() => runVariation("Toggle variation")}>
          <Icon name="variation" /><span>{other()?.kind === "variation" ? "Resume" : "Variation"}</span>
        </button>
      </div>
    );
  }

  function playerStrip(color: Color) {
    return (
      <PlayerStrip color={color} game={game()} players={players()} playing={inPlayMode()}
        completed={completedSide()} bot={computer.automatic()[color]}
        canToggle={computer.canToggle()} onToggle={() => computer.toggleSide(color)}>
        <Show when={bottom() !== color}>
          <div class={styles.row}>
            <Show when={tool() === "Evaluation"}><VariationControls /></Show>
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
        <span role="status" class={styles.spoken}>
          {inVariation() && "Variation. "}{inPlayMode() && status(game())}
        </span>
        {playerStrip(flipped() ? "white" : "black")}
        <Board tilt={settings.boardTilt()} on3DFailure={settings.fallback}
          config={settings.config()} pieceBrightness={settings.pieceBrightness()} pieceSize={settings.pieceSize()}
          game={game()} moveGrade={moveGrade()} flipped={flipped()} coordinates={coordinates()} onMove={play}
          played={history().played} variation={inVariation()} input={boardAction() ?? boardInput()} editor={editor.board()}
          training={coordinateBoard()}
          promotion={keyboard.promotion} preview={boardPreview()}
          openingHint={openings.hint()} feedback={feedback()} />
        <div class={styles.lower}>
          {playerStrip(bottom())}
          <keyboard.Controls toggle={shortcut("Toggle move input")} confirm={shortcut("Confirm")} />
        </div>
      </div>
      <shortcuts.Panels inert={promoting()} selected={tool()} progress={
        <Show when={localPlay()}>
          <aside class={styles.progress} aria-label="Training progress">
            <StatsPanel progress={progress} />
          </aside>
        </Show>
      }>
        <ToolPanel title="Editor">
          <editor.Controls />
        </ToolPanel>
        <Show when={tool() === "Evaluation"}>
          <openingBook.Status />
        </Show>
        <Show when={computer.failed()}><ErrorNotice message="Computer unavailable." /></Show>
        <Evaluation other={other()?.history.line} variation={inVariation()} onGrade={setMoveGrade}
          line={line()} cursor={cursor()} go={setCursor} evaluate={settings.engine().evaluate}
          milliseconds={settings.analysisMs()} book={openingBook.book()} />
        <ToolPanel title="Puzzles">
          <practice.Controls />
          <practice.PuzzleControls />
          <Show when={practice.solution() && !practice.filtering()}><LineHistory /></Show>
        </ToolPanel>
        <ToolPanel title="Programs">
          <Show when={progress.profile} fallback={
            <span>{localPlay() ? "Create or load a profile in Stats to use Programs."
              : "Open Chess locally and create or load a profile to use Programs."}</span>
          }>
            <practice.Controls />
            <practice.ProgramControls />
          </Show>
        </ToolPanel>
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
