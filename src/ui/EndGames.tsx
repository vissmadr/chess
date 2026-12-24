import { batch, createEffect, createMemo, createSignal, For, Match, on, onCleanup, Show, Switch } from "solid-js";
import { drills, themes } from "../endgames/catalog.ts";
import type { Theme } from "../endgames/catalog.ts";
import { createDrillPicker, drillExample, drillPosition, drillResult, exampleStep } from "../endgames/drills.ts";
import type { DrillSession } from "../endgames/drills.ts";
import { probe } from "../endgames/tablebase.ts";
import { lastMoveText } from "../rules/index.ts";
import type { Game, Piece } from "../rules/index.ts";
import { Icon, PieceIcon } from "./Icon";
import layout from "./GameView.module.css";
import styles from "./EndGames.module.css";

type Page = "Themes" | Theme | "Board";
export type EndGame = DrillSession & { example: readonly [Game, ...Game[]] };

const symbols: Record<Theme, Piece> = {
  Checkmates: "K", Pawn: "P", "Minor Piece": "B", Rook: "R", Queen: "Q", Imbalances: "N",
};

function ThemeIcon(props: { theme: Theme }) {
  return (
    <span class={styles.symbol} data-theme={props.theme}>
      <PieceIcon piece={symbols[props.theme]} />
      <Show when={props.theme === "Imbalances"}><PieceIcon piece="r" /></Show>
    </span>
  );
}

export function createEndGames(
  session: () => EndGame | undefined,
  game: () => Game,
  cursor: () => number,
  start: (selection: EndGame) => void,
  atEnd: () => boolean,
  respond: (next: Game) => void,
  finishPromotion: () => void,
) {
  const pick = createDrillPicker();
  const [page, setPage] = createSignal<Page>("Themes");
  const active = createMemo(() => page() === "Board" ? session() : undefined);
  const [verified, setVerified] = createSignal<Game>();
  const result = createMemo(() => {
    const current = active();
    if (!current) return;
    if (verified() === game()) return "Complete";
    return drillResult(current, game(), current.example.at(-1));
  });
  const complete = () => result() === "Complete";
  const missed = () => result() === "Try again";

  function begin(selection: DrillSession) {
    const example = drillExample(selection);
    batch(() => {
      setPage("Board");
      start({ ...selection, example });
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
  const [probing, setProbing] = createSignal(false);
  const [attempt, setAttempt] = createSignal(0);
  const retryProbe = () => setAttempt(n => n + 1);
  const hintMove = () => hint()?.beforeClaim ? undefined : hint()?.lastMove ?? undefined;

  createEffect(on([active, game], () => setShowHint(false)));

  createEffect(() => {
    attempt();
    setHint(undefined);
    setUnavailable(false);
    setProbing(false);
    const current = active();
    if (!current || result()) return;
    const board = game();
    const white = board.position.turn === "white";
    if (white ? !showHint() : !atEnd()) return;

    const step = exampleStep(current.example, board, cursor());
    if (step) {
      if (white) {
        setHint(step);
        return;
      }
      const timer = window.setTimeout(() => respond(step), 450);
      onCleanup(() => window.clearTimeout(timer));
      return;
    }

    setProbing(true);
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    const lookup = probe(board, import.meta.env.BASE_URL + "three-piece.bin.gz", signal);
    const pause = white ? undefined : new Promise(resolve => window.setTimeout(resolve, 350));
    Promise.all([lookup, pause]).then(([{ next, outcome }]) => {
      if (controller.signal.aborted || game() !== board) return;
      setProbing(false);
      if (white) setHint(next);
      else if (outcome === "loss" && drillResult(current, board, board) === "Complete") {
        setVerified(board);
        finishPromotion();
      } else respond(next);
    }, error => {
      if (controller.signal.aborted || game() !== board) return;
      console.error("Endgame lookup failed.", error);
      setProbing(false);
      setUnavailable(true);
    });
  });

  function Heading(props: { title: string; back: Page }) {
    return (
      <div class={styles.heading}>
        <button aria-label={"Back to " + props.back} onClick={() => setPage(props.back)}>
          <Icon name="previous" />
        </button>
        <strong>{props.title}</strong>
      </div>
    );
  }

  function Home() {
    return (
      <>
        <div class={styles.title}>
          <div class={styles.promotion}><PieceIcon piece="Q" /><PieceIcon piece="P" /></div>
          <strong>End Games</strong>
        </div>
        <div class={styles.list}>
          <For each={themes}>{theme => (
            <button onClick={() => setPage(theme)}>
              <ThemeIcon theme={theme} />{theme}<Icon name="next" />
            </button>
          )}</For>
        </div>
      </>
    );
  }

  function Topic(props: { current: EndGame }) {
    const drill = () => props.current.drill;
    const goal = () => drillPosition(props.current).goal;
    const suggestion = () => {
      const next = hint();
      if (next) return next.beforeClaim ? "Claim draw" : lastMoveText(next);
    };
    return (
      <>
        <div class={styles.topic}>
          <Heading title={drill().name} back={drill().group} />
          <span class={styles.goal} role="img" aria-label={goal()} title={goal()}>
            <Switch fallback={<Icon name="trophy" />}>
              <Match when={goal() === "Checkmate"}>#</Match>
              <Match when={goal() === "Draw or win"}>½</Match>
            </Switch>
          </span>
        </div>
        <span class={layout.spoken} role="status">{result() ?? suggestion() ?? goal()}</span>
        <div class={styles.actions}>
          <button class={missed() ? layout.primary : ""} aria-keyshortcuts={missed() ? "S Shift+S" : "Shift+S"}
            title="Retry (Shift+S)" onClick={retry}>Retry</button>
          <Show when={!unavailable()} fallback={
            <button aria-label="Retry lookup" title="Retry lookup" class={layout.errorBorder} onClick={retryProbe}>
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
          <>
            <Heading title={theme()} back="Themes" />
            <div class={styles.hero}><ThemeIcon theme={theme()} /></div>
            <div class={styles.list}>
              <For each={drills.filter(item => item.group === theme())}>{drill => (
                <button onClick={() => begin(pick(drill))}>{drill.name}<Icon name="next" /></button>
              )}</For>
            </div>
          </>
        )}</Match>
      </Switch>
    );
  }

  return { Controls, active, result, advance, retry, hintMove, probing, unavailable, retryProbe };
}
