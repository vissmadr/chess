import { batch, createEffect, createMemo, createSignal, For, Match, on, onCleanup, Show, Switch } from "solid-js";
import type { JSX } from "solid-js";
import { drills, themes } from "../endgames/catalog.ts";
import type { Theme } from "../endgames/catalog.ts";
import { createDrillPicker, drillPosition, drillResult } from "../endgames/drills.ts";
import type { DrillSession } from "../endgames/drills.ts";
import { drillReply } from "../endgames/reply.ts";
import type { EarlyFinish } from "../endgames/reply.ts";
import type { EndgameSearch } from "../engines/types.ts";
import { claimedDraw, lastMoveText } from "../rules/index.ts";
import type { Game, Piece } from "../rules/index.ts";
import { Pieces } from "./Pieces";
import { shortcutTitle } from "./hotkeys";
import { useShortcut } from "./ToolPanel";
import pieceList from "./PieceList.module.css";
import { Icon } from "./Icon";
import layout from "./GameView.module.css";
import styles from "./EndGames.module.css";

type Page = "Themes" | Theme | "Board";

const symbols: Record<Theme, Piece> = {
  Checkmates: "K", Pawn: "P", "Minor Piece": "N", Rook: "R", Queen: "Q", Imbalances: "B",
};

export function createEndGames(
  endgameSearch: () => EndgameSearch,
  session: () => DrillSession | undefined,
  game: () => Game,
  start: (selection: DrillSession) => void,
  atEnd: () => boolean,
  respond: (next: Game) => void,
  finishEarly: (result: EarlyFinish["result"]) => void,
) {
  const pick = createDrillPicker();
  const [page, setPage] = createSignal<Page>("Themes");
  const active = createMemo(() => page() === "Board" ? session() : undefined);
  const [earlyFinish, setEarlyFinish] = createSignal<EarlyFinish>();
  const result = createMemo(() => {
    const current = active();
    if (!current) return;
    const finish = earlyFinish();
    if (finish?.board === game()) return finish.result;
    if (finish?.result === "Try again" && finish.reply === game()) return finish.result;
    return drillResult(current, game());
  });
  const [solved, setSolved] = createSignal(false);
  const missed = () => result() === "Try again";

  // Reviewing earlier moves keeps the shortcut available for this attempt.
  createEffect(() => {
    if (result() === "Complete") setSolved(true);
  });

  function begin(selection: DrillSession) {
    batch(() => {
      setSolved(false);
      setEarlyFinish(undefined);
      setPage("Board");
      start(selection);
    });
  }

  function next() {
    const current = active();
    if (current) begin(pick(current.drill));
  }

  function retry() {
    const current = active();
    if (current) begin(current);
  }

  function advance() {
    if (missed()) retry();
    else if (solved()) next();
  }

  const [showHint, setShowHint] = createSignal(false);
  const [response, setResponse] = createSignal<"searching" | "failed" | Game>();
  const searching = () => response() === "searching";
  const unavailable = () => response() === "failed";
  const hint = createMemo(() => {
    const next = response();
    if (typeof next !== "object") return;
    if (claimedDraw(next)) return { move: undefined, label: "½", spoken: "Claim draw" };
    const text = lastMoveText(next);
    return { move: next.lastMove ?? undefined, label: text, spoken: text };
  });
  const hintMove = () => hint()?.move;
  const [attempt, setAttempt] = createSignal(0);
  const retrySearch = () => setAttempt(n => n + 1);

  createEffect(on([active, game], () => setShowHint(false)));

  createEffect(() => {
    const finish = earlyFinish();
    if (finish?.result !== "Try again" || !active() || game() !== finish.board || !atEnd()) return;
    // Let the board's 800 ms failure flash finish before showing Black's reply.
    const timer = window.setTimeout(() => respond(finish.reply), 800);
    onCleanup(() => window.clearTimeout(timer));
  });

  createEffect(() => {
    attempt();
    setResponse(undefined);
    const current = active();
    if (!current || result()) return;
    const board = game();
    const white = board.position.turn === "white";
    if (white ? !showHint() : !atEnd()) return;

    const search = endgameSearch();
    setResponse("searching");
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const pending = white
      ? search(board, controller.signal).then(reply => reply.next)
      : drillReply(current, board, search, controller.signal);
    pending.then(next => {
      if (controller.signal.aborted || game() !== board) return;
      if ("board" in next) {
        setEarlyFinish(next);
        finishEarly(next.result);
      } else if (white) setResponse(next);
      else respond(next);
    }, error => {
      if (controller.signal.aborted || game() !== board) return;
      console.error("Endgame search failed.", error);
      setResponse("failed");
    });
  });

  function Back(props: { to: Theme | "Themes"; children?: JSX.Element }) {
    return (
      <button class={pieceList.row} aria-label={"Back to " + props.to} onClick={() => setPage(props.to)}>
        <span class={pieceList.back}><Icon name="previous" /></span>
        Back
        {props.children}
      </button>
    );
  }

  function Home() {
    return (
      <div class={pieceList.list}>
        <For each={themes}>{theme => (
          <button class={pieceList.row} onClick={() => setPage(theme)}>
            <Pieces pieces={[symbols[theme]]} />{theme}<Icon name="next" />
          </button>
        )}</For>
      </div>
    );
  }

  function Topic(props: { current: DrillSession }) {
    const shortcut = useShortcut();
    const drill = () => props.current.drill;
    const canAdvance = () => solved() && !missed();
    const advanceKey = () => canAdvance() ? shortcut("Start / Advance") : undefined;
    const goal = () => drillPosition(props.current).goal;
    return (
      <>
        <Back to={drill().group}>
          <span class={styles.goal} role="img" aria-label={goal()} title={goal()}>
            <Switch fallback={<Icon name="trophy" />}>
              <Match when={goal() === "Checkmate"}>#</Match>
              <Match when={goal() === "Draw or win"}>½</Match>
            </Switch>
          </span>
        </Back>
        <span class={layout.spoken} role="status">{result() ?? hint()?.spoken ?? goal()}</span>
        <div class={layout.choices + " " + styles.actions}>
          <button class={missed() ? layout.primary : ""}
            aria-keyshortcuts={[missed() && shortcut("Start / Advance"), shortcut("Retry")].filter(Boolean).join(" ") || undefined}
            title={shortcutTitle("Retry", shortcut("Retry"))} onClick={retry}>Retry</button>
          <Show when={!unavailable()} fallback={
            <button aria-label="Retry search" title="Retry search" class={layout.errorBorder} onClick={retrySearch}>
              {game().position.turn === "white" ? "Hint" : "Reply"}
            </button>
          }>
            <button aria-label="Hint" aria-pressed={showHint()} disabled={!!result() || game().position.turn !== "white"}
              onClick={() => setShowHint(value => !value)}>
              {hint()?.label ?? "Hint"}
            </button>
          </Show>
          <button class={canAdvance() ? layout.primary : ""} aria-keyshortcuts={advanceKey()}
            title={shortcutTitle("Next position", advanceKey())} onClick={next}>Next position</button>
        </div>
      </>
    );
  }

  function Controls() {
    return (
      <Switch fallback={<Home />}>
        <Match when={active()}>{current => <Topic current={current()} />}</Match>
        <Match when={themes.find(theme => theme === page())}>{theme => (
          <div class={pieceList.list}>
            <Back to="Themes" />
            <For each={drills.filter(item => item.group === theme())}>{drill => (
              <button class={pieceList.row} onClick={() => begin(pick(drill))}>
                <Pieces pieces={drill.icon} />{drill.name}<Icon name="next" />
              </button>
            )}</For>
          </div>
        )}</Match>
      </Switch>
    );
  }

  return { Controls, active, result, advance, retry, hintMove, searching, unavailable, retrySearch };
}
