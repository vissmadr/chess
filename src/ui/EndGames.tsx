import { batch, createEffect, createMemo, createSignal, createUniqueId, For, Match, on, onCleanup, Show, Switch } from "solid-js";
import type { JSX } from "solid-js";
import { drills, themes } from "../endgames/catalog.ts";
import type { Drill, Theme } from "../endgames/catalog.ts";
import { createDrillPicker, drillPosition, drillResult } from "../endgames/drills.ts";
import type { DrillSession } from "../endgames/drills.ts";
import type { EndgameSearch } from "../engines/types.ts";
import { colorOf, lastMoveText } from "../rules/index.ts";
import type { Game, Piece } from "../rules/index.ts";
import { pieceArtwork } from "./board/piece-art";
import { Icon } from "./Icon";
import layout from "./GameView.module.css";
import styles from "./EndGames.module.css";

type Page = "Themes" | Theme | "Board";

const symbols: Record<Theme, Piece> = {
  Checkmates: "K", Pawn: "P", "Minor Piece": "N", Rook: "R", Queen: "Q", Imbalances: "B",
};

// Draw the farthest piece first, leaving each silhouette visible above the next.
const placements = {
  1: ["translate(0 0)"],
  2: ["translate(27 0) scale(.8)", "translate(-8 16) scale(.84)"],
  3: ["translate(-6 -1) scale(.65)", "translate(41 -1) scale(.65)", "translate(14 31) scale(.72)"],
};

function Pieces(props: { pieces: Drill["icon"] }) {
  return (
    <svg class={styles.pieces} viewBox="0 0 100 100" aria-hidden="true">
      <For each={props.pieces}>{(piece, index) => {
        const { svg, colors } = pieceArtwork(piece);
        return (
          <g transform={placements[props.pieces.length][index()]} class={colorOf(piece) === "black" ? styles.dark : ""}>
            <For each={svg.layers}>{([body, shade]) => {
              const id = createUniqueId();
              return (
                <>
                  <clipPath id={id}><path d={body} clip-rule="evenodd" /></clipPath>
                  <path d={body} fill={colors.fill} fill-rule="evenodd" />
                  <path d={shade} fill={colors.shade} clip-path={`url(#${id})`} />
                  <path d={body} fill="none" stroke={colors.edge} stroke-width="3.2" stroke-linejoin="round" />
                </>
              );
            }}</For>
            <Show when={svg.detail}>{detail => <path d={detail()} fill={colors.edge} />}</Show>
          </g>
        );
      }}</For>
    </svg>
  );
}

export function createEndGames(
  endgameSearch: () => EndgameSearch,
  session: () => DrillSession | undefined,
  game: () => Game,
  start: (selection: DrillSession) => void,
  atEnd: () => boolean,
  respond: (next: Game) => void,
  finishPromotion: () => void,
) {
  const pick = createDrillPicker();
  const [page, setPage] = createSignal<Page>("Themes");
  const active = createMemo(() => page() === "Board" ? session() : undefined);
  const [winningPromotion, setWinningPromotion] = createSignal<Game>();
  const result = createMemo(() => {
    const current = active();
    if (!current) return;
    return drillResult(current, game(), winningPromotion() === game());
  });
  const complete = () => result() === "Complete";
  const missed = () => result() === "Try again";

  function begin(selection: DrillSession) {
    batch(() => {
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
    else if (complete()) next();
  }

  const [showHint, setShowHint] = createSignal(false);
  const [hint, setHint] = createSignal<Game>();
  const [unavailable, setUnavailable] = createSignal(false);
  const [searching, setSearching] = createSignal(false);
  const [attempt, setAttempt] = createSignal(0);
  const retrySearch = () => setAttempt(n => n + 1);
  const hintMove = () => hint()?.beforeClaim ? undefined : hint()?.lastMove ?? undefined;

  createEffect(on([active, game], () => setShowHint(false)));

  createEffect(() => {
    attempt();
    setHint(undefined);
    setUnavailable(false);
    setSearching(false);
    const current = active();
    if (!current || result()) return;
    const board = game();
    const white = board.position.turn === "white";
    if (white ? !showHint() : !atEnd()) return;

    const search = endgameSearch();
    setSearching(true);
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    search(board, controller.signal).then(({ next, forcedLoss }) => {
      if (controller.signal.aborted || game() !== board) return;
      setSearching(false);
      if (white) setHint(next);
      else if (forcedLoss && drillResult(current, board, true) === "Complete") {
        setWinningPromotion(board);
        finishPromotion();
      } else respond(next);
    }, error => {
      if (controller.signal.aborted || game() !== board) return;
      console.error("Endgame search failed.", error);
      setSearching(false);
      setUnavailable(true);
    });
  });

  function Back(props: { to: Theme | "Themes"; children?: JSX.Element }) {
    return (
      <button class={styles.row} aria-label={"Back to " + props.to} onClick={() => setPage(props.to)}>
        <span class={styles.back}><Icon name="previous" /></span>
        Back
        {props.children}
      </button>
    );
  }

  function Home() {
    return (
      <div class={styles.list}>
        <For each={themes}>{theme => (
          <button class={styles.row} onClick={() => setPage(theme)}>
            <Pieces pieces={[symbols[theme]]} />{theme}<Icon name="next" />
          </button>
        )}</For>
      </div>
    );
  }

  function Topic(props: { current: DrillSession }) {
    const drill = () => props.current.drill;
    const goal = () => drillPosition(props.current).goal;
    const suggestion = () => {
      const next = hint();
      if (next) return next.beforeClaim ? "Claim draw" : lastMoveText(next);
    };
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
        <span class={layout.spoken} role="status">{result() ?? suggestion() ?? goal()}</span>
        <div class={styles.actions}>
          <button class={missed() ? layout.primary : ""} aria-keyshortcuts={missed() ? "S Shift+S" : "Shift+S"}
            title="Retry (Shift+S)" onClick={retry}>Retry</button>
          <Show when={!unavailable()} fallback={
            <button aria-label="Retry search" title="Retry search" class={layout.errorBorder} onClick={retrySearch}>
              {game().position.turn === "white" ? "Hint" : "Reply"}
            </button>
          }>
            <button aria-label="Hint" aria-pressed={showHint()} disabled={!!result() || game().position.turn !== "white"}
              onClick={() => setShowHint(value => !value)}>
              {hint()?.beforeClaim ? "½" : suggestion() ?? "Hint"}
            </button>
          </Show>
          <button class={complete() ? layout.primary : ""} aria-keyshortcuts={complete() ? "S" : undefined}
            onClick={next}>Next position</button>
        </div>
      </>
    );
  }

  function Controls() {
    return (
      <Switch fallback={<Home />}>
        <Match when={active()}>{current => <Topic current={current()} />}</Match>
        <Match when={themes.find(theme => theme === page())}>{theme => (
          <div class={styles.list}>
            <Back to="Themes" />
            <For each={drills.filter(item => item.group === theme())}>{drill => (
              <button class={styles.row} onClick={() => begin(pick(drill))}>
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
