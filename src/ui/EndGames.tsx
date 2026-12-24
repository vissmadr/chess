import { batch, createEffect, createMemo, createSignal, For, Match, onCleanup, Show, Switch, untrack } from "solid-js";
import { drills, themes } from "../endgames/catalog.ts";
import type { Drill, Theme } from "../endgames/catalog.ts";
import { drillExample, drillPosition, drillResult } from "../endgames/drills.ts";
import type { DrillSession } from "../endgames/drills.ts";
import { bestTimes, readScores } from "../endgames/scores.ts";
import type { Score } from "../endgames/scores.ts";
import { probe } from "../endgames/tablebase.ts";
import type { Game, Piece } from "../rules/index.ts";
import { stopwatch } from "./coordinate-training";
import { ErrorNotice } from "./ErrorNotice";
import { Icon, PieceIcon } from "./Icon";
import layout from "./GameView.module.css";
import styles from "./EndGames.module.css";

const modes = ["Practice", "Challenge", "Learn"] as const;
type Mode = typeof modes[number];
type Page = "Themes" | "Leaderboard" | Theme | "Setup" | "Board";
export type EndGame = DrillSession & { learn: boolean; example: readonly [Game, ...Game[]] };

const scoreKey = "chess.endGames.times";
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
  go: (index: number) => void,
  atEnd: () => boolean,
  respond: (next: Game) => void,
  finishPromotion: () => void,
) {
  const first = drills[0];
  if (!first) throw new Error("Missing first endgame.");
  const [page, setPage] = createSignal<Page>("Themes");
  const [setup, setSetup] = createSignal<DrillSession>({ drill: first, index: 0, side: "white" });
  const [choice, setChoice] = createSignal<Mode>("Practice");
  const active = createMemo(() => page() === "Board" ? session() : undefined);
  const selected = () => active() ?? setup();
  const [challenge, setChallenge] = createSignal(false);

  function mode(): Mode {
    const current = active();
    if (!current) return choice();
    if (challenge()) return "Challenge";
    return current.learn ? "Learn" : "Practice";
  }

  const [verified, setVerified] = createSignal<Game>();
  const result = createMemo(() => {
    const current = active();
    if (!current) return;
    if (verified() === game()) return "Complete";
    return drillResult(current, game(), current.example.at(-1));
  });
  const complete = () => result() === "Complete";
  const missed = () => result() === "Try again";
  const [elapsed, setElapsed] = createSignal(0);
  const [failed, setFailed] = createSignal(false);
  const [scores, setScores] = createSignal<Score[]>([]);

  function loadScores() {
    try {
      setScores(readScores(localStorage.getItem(scoreKey)));
      setFailed(false);
    } catch (error) {
      console.error("Could not load End Games scores.", error);
      setFailed(true);
    }
  }

  function saveTime(drill: Drill) {
    const now = new Date();
    const entry = { name: drill.name, at: now.getTime(), elapsed: Math.max(1, Math.round(elapsed())) };
    loadScores();
    const times = bestTimes([...scores(), entry], 90, now, true);
    setScores(times);
    try {
      localStorage.setItem(scoreKey, JSON.stringify(times));
    } catch (error) {
      console.error("Could not save End Games time.", error);
      setFailed(true);
    }
  }

  function open(drill: Drill, mode: Mode) {
    setSetup({ drill, side: selected().side, index: 0 });
    setChoice(mode);
    setPage("Setup");
    loadScores();
  }

  function begin(selection: DrillSession, mode: Mode) {
    const example = drillExample(selection);
    batch(() => {
      setChallenge(mode === "Challenge");
      setPage("Board");
      start({ ...selection, example, learn: mode === "Learn" });
    });
  }

  function select(selection: DrillSession) {
    if (active()) begin(selection, mode());
    else setSetup(selection);
  }

  function next() {
    const { drill, index, side } = selected();
    begin({ drill, index: (index + 1) % drill.positions.length, side }, mode());
  }

  function retry() {
    const current = active();
    if (!current) return;
    begin(challenge() ? { ...current, index: 0 } : current, mode());
  }

  function startOrAdvance() {
    const current = active();
    if (!current) {
      if (page() !== "Setup" && page() !== "Board") return;
      begin(selected(), choice());
    } else if (current.learn && cursor() < current.example.length - 1) go(cursor() + 1);
    else if (missed() || (challenge() && complete() && current.index === current.drill.positions.length - 1)) retry();
    else if (!challenge() && complete()) next();
  }

  const opponent = createMemo(() => {
    const current = active();
    if (current && !current.learn && atEnd() && !result() && game().position.turn !== current.side) return current;
  });

  const reply = createMemo(() => {
    const current = opponent();
    if (!current) return;
    // A transposition can have different repetition or fifty-move rights.
    let position: Game | null = game();
    for (let i = cursor(); i >= 0; i--) {
      if (!position || current.example[i]?.key !== position.key) return;
      position = position.previous;
    }
    return current.example[cursor() + 1]?.lastMove;
  });

  const [unavailable, setUnavailable] = createSignal(false);
  const [attempt, setAttempt] = createSignal(0);
  const probing = () => !!opponent() && !reply() && !unavailable();

  createEffect(() => {
    attempt();
    setUnavailable(false);
    const current = opponent();
    if (!current || reply()) return;
    const board = game();
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    const lookup = probe(board, import.meta.env.BASE_URL + "three-piece.bin.gz", signal);
    const pause = new Promise(resolve => window.setTimeout(resolve, 350));
    Promise.all([lookup, pause]).then(([{ next, outcome }]) => {
      if (controller.signal.aborted || game() !== board) return;
      if (outcome === "loss" && drillResult(current, board, board) === "Complete") {
        setVerified(board);
        finishPromotion();
      } else respond(next);
    }, error => {
      if (controller.signal.aborted || game() !== board) return;
      console.error("Endgame lookup failed.", error);
      setUnavailable(true);
    });
  });

  // Time the player's turns only, independent of engine speed and transition delays.
  let spent = 0;
  createEffect(() => {
    const current = active();
    if (!current || !challenge()) return;
    if (!current.index && !cursor()) {
      spent = 0;
      setElapsed(0);
    }
    if (complete()) {
      if (current.index === current.drill.positions.length - 1) {
        untrack(() => saveTime(current.drill));
        return;
      }
      const timer = window.setTimeout(next, 700);
      onCleanup(() => window.clearTimeout(timer));
      return;
    }
    if (missed() || current.side !== game().position.turn) return;
    const start = performance.now();
    const tick = () => setElapsed(spent + performance.now() - start);
    const timer = window.setInterval(tick, 100);
    onCleanup(() => {
      window.clearInterval(timer);
      spent += performance.now() - start;
      setElapsed(spent);
    });
  });

  function leave() {
    setChallenge(false);
  }

  function Heading(props: { title: string; back: Page }) {
    return (
      <div class={styles.heading}>
        <button aria-label={"Back to " + props.back} onClick={() => {
          leave();
          setPage(props.back);
        }}><Icon name="previous" /></button>
        <strong>{props.title}</strong>
      </div>
    );
  }

  function Home() {
    const [days, setDays] = createSignal(90);
    const times = createMemo(() => bestTimes(scores(), days(), new Date()));
    return (
      <>
        <div class={styles.title}>
          <div class={styles.promotion}><PieceIcon piece="Q" /><PieceIcon piece="P" /></div>
          <strong>End Games</strong>
        </div>
        <div class={layout.pair}>
          <For each={["Themes", "Leaderboard"] as const}>{view => (
            <button aria-pressed={page() === view} onClick={() => {
              if (view === "Leaderboard") loadScores();
              setPage(view);
            }}>{view}</button>
          )}</For>
        </div>
        <Show when={page() === "Themes"} fallback={
          <>
            <div class={layout.pair}>
              <For each={[1, 90]}>{count => (
                <button aria-pressed={days() === count} onClick={() => setDays(count)}>
                  {count === 1 ? "Today" : "90 days"}
                </button>
              )}</For>
            </div>
            <div class={styles.list} aria-label="Personal bests" role="group">
              <For each={times()} fallback={<span class={styles.empty}>No times yet</span>}>{time => {
                const drill = drills.find(item => item.name === time.name);
                return drill && (
                  <button onClick={() => open(drill, "Challenge")}>
                    {time.name}<strong>{stopwatch(time.elapsed)}</strong>
                  </button>
                );
              }}</For>
            </div>
          </>
        }>
          <div class={styles.list}>
            <For each={themes}>{theme => (
              <button onClick={() => setPage(theme)}>
                <ThemeIcon theme={theme} />{theme}<Icon name="next" />
              </button>
            )}</For>
          </div>
        </Show>
      </>
    );
  }

  function Topic() {
    const drill = () => selected().drill;
    const goal = () => drillPosition(selected()).goal;
    const best = createMemo(() => bestTimes(scores(), 90, new Date()).find(score => score.name === drill().name));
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
        <div class={styles.modes}>
          <For each={modes}>{item => (
            <button aria-pressed={mode() === item} onClick={() => {
              if (mode() === item) return;
              const { drill, index, side } = selected();
              setSetup({ drill, index: item === "Challenge" ? 0 : index, side });
              leave();
              setChoice(item);
              setPage("Setup");
            }}>{item}</button>
          )}</For>
        </div>
        <Show when={!challenge()}>
          <div class={layout.pair} role="group" aria-label="Play as">
            <For each={["white", "black"] as const}>{side => (
              <button aria-pressed={selected().side === side}
                onClick={() => side !== selected().side && select({ ...selected(), side })}>
                {side === "white" ? "White" : "Black"}
              </button>
            )}</For>
          </div>
        </Show>
        <Show when={mode() !== "Challenge"} fallback={
          <div class={styles.timer}>
            <strong role="timer">{stopwatch(challenge() ? elapsed() : 0)}</strong>
            <Show when={best()}>{score => <span><Icon name="trophy" />{stopwatch(score().elapsed)}</span>}</Show>
          </div>
        }>
          <div class={layout.row} role="group" aria-label="Starting position">
            <For each={drill().positions}>{(_, index) => (
              <button aria-label={"Position " + (index() + 1)} aria-pressed={selected().index === index()}
                onClick={() => index() !== selected().index && select({ ...selected(), index: index() })}>
                {index() + 1}
              </button>
            )}</For>
          </div>
        </Show>
        <span class={layout.spoken} role="status">{result() ?? goal()}</span>
        <Show when={challenge()}>
          <div class={styles.steps} role="group" aria-label="Challenge progress">
            <For each={drill().positions}>{(_, index) => (
              <span aria-current={index() === selected().index ? "step" : undefined}
                data-solved={index() < selected().index || (index() === selected().index && complete())}>
                {index() + 1}
              </span>
            )}</For>
          </div>
        </Show>
        <Show when={active()} fallback={
          <button class={layout.primary} aria-keyshortcuts="S" onClick={startOrAdvance}>Start</button>
        }>
          <Show when={!challenge()} fallback={
            <button class={missed() ? layout.errorBorder : ""} aria-keyshortcuts="Shift+S" onClick={retry}>
              Restart challenge
            </button>
          }>
            <div class={layout.pair}>
              <button class={missed() ? layout.primary : ""} aria-keyshortcuts={missed() ? "S Shift+S" : "Shift+S"}
                title="Retry (Shift+S)" onClick={retry}>Retry</button>
              <button class={complete() || active()?.learn ? layout.primary : ""}
                aria-keyshortcuts={complete() || active()?.learn ? "S" : undefined}
                onClick={() => active()?.learn ? startOrAdvance() : next()}>
                {active()?.learn && !complete() ? "Next move" : "Next position"}
              </button>
            </div>
          </Show>
        </Show>
      </>
    );
  }

  function Controls() {
    return (
      <>
        <Show when={failed()}><ErrorNotice message="End Games storage unavailable." /></Show>
        <Switch>
          <Match when={page() === "Themes" || page() === "Leaderboard"}><Home /></Match>
          <Match when={page() === "Setup" || page() === "Board"}><Topic /></Match>
          <Match when={themes.find(theme => theme === page())}>{theme => (
            <>
              <Heading title={theme()} back="Themes" />
              <div class={styles.hero}><ThemeIcon theme={theme()} /></div>
              <div class={styles.list}>
                <For each={drills.filter(item => item.group === theme())}>{drill => (
                  <button onClick={() => open(drill, "Practice")}>{drill.name}<Icon name="next" /></button>
                )}</For>
              </div>
            </>
          )}</Match>
        </Switch>
      </>
    );
  }

  return {
    Controls, active, challenge, reply, result, startOrAdvance, retry, leave,
    probing, unavailable, retryProbe: () => setAttempt(n => n + 1),
  };
}
