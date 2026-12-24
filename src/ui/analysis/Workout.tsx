import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { Analyze } from "../../engines/types.ts";
import { readGames } from "../../pgn.ts";
import type { RecordedGame } from "../../pgn.ts";
import { lastMoveText, notation, squareName, uci } from "../../rules/index.ts";
import type { Color, Game } from "../../rules/index.ts";
import { ErrorNotice } from "../ErrorNotice";
import { ToolPanel } from "../ToolPanel";
import { buildReport, decisions, goals, workoutSet } from "./workout-report.ts";
import type { Exercise, Report } from "./workout-report.ts";
import common from "../GameView.module.css";
import styles from "./Workout.module.css";

type Training = { report: Report; solved: ReadonlySet<Exercise> };
export type WorkoutStep = { training: Training; set: Exercise[]; index: number; item: Exercise };

export function createWorkout(analyze: Analyze, line: () => readonly Game[], side: () => Color,
  active: () => WorkoutStep | undefined, start: (step: WorkoutStep) => void, restore: () => void) {
  const [training, setTraining] = createSignal<Training>();
  const [source, setSource] = createSignal<RecordedGame[]>([]);
  const [player, setPlayer] = createSignal("");
  const [color, setColor] = createSignal<Color>();
  const [busy, setBusy] = createSignal("");
  const [error, setError] = createSignal<{ message: string }>();
  const [hint, setHint] = createSignal(0);
  const [message, setMessage] = createSignal("");
  const solved = createMemo(() => {
    const step = active();
    return !!step && !!training()?.solved.has(step.item);
  });
  let request: AbortController | undefined;

  function cancel() {
    request?.abort();
    request = undefined;
    setBusy("");
  }

  async function importFile(file: File) {
    setError(undefined);
    const controller = new AbortController();
    request = controller;
    setBusy("Reading PGN");
    try {
      if (file.size > 2000000) throw new Error("Choose a PGN under 2 MB.");
      const text = await file.text();
      if (controller.signal.aborted) return;
      const games = readGames(text);
      const names = new Map<string, number>();
      for (const { white, black } of games) {
        for (const name of [white, black]) {
          if (name && name !== "?") names.set(name, (names.get(name) ?? 0) + 1);
        }
      }
      setSource(games);
      setPlayer([...names].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "");
      setTraining(undefined);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError({ message: reason instanceof Error ? reason.message : "Could not read PGN." });
    } finally {
      if (request === controller) cancel();
    }
  }

  async function review() {
    const games = source().length ? source() : [{ white: "", black: "", line: line() }];
    const input = decisions(games, player(), color() ?? side());
    if (!input.moves.length) return setError({ message: "No moves to review for this player." });
    const controller = new AbortController();
    request = controller;
    setError(undefined);
    try {
      const result = await buildReport(input, analyze, controller.signal,
        (done, total) => setBusy(`${done} / ${total} positions`));
      if (!controller.signal.aborted) {
        setTraining({ report: result, solved: new Set<Exercise>() });
      }
    } catch {
      if (!controller.signal.aborted) setError({ message: "Workout analysis failed. Try again." });
    } finally {
      if (controller === request) cancel();
    }
  }

  function show(set: Exercise[], index = 0) {
    const item = set[index];
    const current = training();
    if (!item || !current) return;
    start({ training: current, set, index, item });
  }

  createEffect(() => {
    const step = active();
    if (step) setTraining(step.training);
    setHint(0);
    setMessage("");
  });

  function answer(next: Game) {
    const step = active();
    if (!step || !next.lastMove || solved()) return;
    const { item } = step;
    const move = uci(next.lastMove);
    if (next.result !== "Checkmate" && !item.answers.some(candidate => uci(candidate.move) === move)) {
      setMessage(lastMoveText(next) + " · Try again");
      return "failure";
    }
    step.training = { ...step.training, solved: new Set(step.training.solved).add(item) };
    setTraining(step.training);
    setMessage(lastMoveText(next) + " · Correct");
    return "success";
  }

  function advance() {
    const step = active();
    if (!step) {
      const current = training();
      if (current) show(workoutSet(current.report, current.solved));
      else if (!busy()) void review();
    } else if (step.index + 1 < step.set.length) show(step.set, step.index + 1);
    else restore();
  }

  function Setup() {
    let file!: HTMLInputElement;
    onCleanup(cancel);
    const names = createMemo(() => [...new Set(source().flatMap(game => [game.white, game.black]))]
      .filter(name => name && name !== "?"));
    return (
      <>
        <div class={common.row}>
          <button aria-pressed={!source().length} disabled={!!busy()}
            onClick={() => { setSource([]); setPlayer(""); }}>Current game</button>
          <button aria-pressed={!!source().length} disabled={!!busy()} onClick={() => file.click()}>Import PGN</button>
          <input hidden ref={file} type="file" accept=".pgn" onChange={event => {
            const selected = event.currentTarget.files?.[0];
            if (selected) void importFile(selected);
            event.currentTarget.value = "";
          }} />
        </div>
        <Show when={source().length}>
          <label class={styles.summary}>{source().length} imported
            <select aria-label="Player" disabled={!!busy()} onChange={event => setPlayer(event.currentTarget.value)}>
              <option value="" selected={!player()}>By color</option>
              <For each={names()}>{name => <option value={name} selected={player() === name}>{name}</option>}</For>
            </select>
          </label>
        </Show>
        <Show when={!player()}>
          <div class={common.pair}>
            <For each={["white", "black"] as const}>{value => (
              <button disabled={!!busy()} aria-pressed={(color() ?? side()) === value}
                onClick={() => setColor(value)}>{value === "white" ? "White" : "Black"}</button>
            )}</For>
          </div>
        </Show>
        <Show when={busy()} fallback={
          <button class={common.primary} disabled={!source().length && line().length < 2}
            onClick={review}>Build report</button>
        }>
          <div class={styles.summary} aria-busy="true">{busy()}<button onClick={cancel}>Cancel</button></div>
        </Show>
        <small>Find missed chances in your games and retry them on the board. Analysis stays in this tab.</small>
      </>
    );
  }

  function Panel() {
    return (
      <ToolPanel title="Workout">
        <Show when={error()} keyed>{issue => <ErrorNotice message={issue.message} />}</Show>
        <Show when={active()} keyed fallback={
          <Show when={training()} keyed fallback={<Setup />}>{current => {
            const data = current.report;
            const set = workoutSet(data, current.solved);
            return (
              <>
                <div class={styles.summary}><strong>{data.games} {data.games === 1 ? "game" : "games"}</strong>
                  <span>{current.solved.size} / {data.exercises.length} solved</span></div>
                <small>Missed chances / moves reviewed</small>
                <For each={data.rows}>{row => (
                  <button class={styles.phase} disabled={!workoutSet(data, current.solved, row.phase).length}
                    onClick={() => show(workoutSet(data, current.solved, row.phase))}>
                    <span class={styles.summary}>{row.phase}<span>{row.misses} / {row.total}</span></span>
                    <span class={styles.track}><span style={{ width: 100 * row.misses / (row.total || 1) + "%" }} /></span>
                  </button>
                )}</For>
                <Show when={set[0]} fallback={<strong>{data.exercises.length ? "Workout complete" : "No missed chances found"}</strong>}>
                  {first => <>
                    <small>Focus · {first().phase}</small>
                    <button class={common.primary} onClick={advance}>Start workout · {set.length}</button>
                  </>}
                </Show>
                <For each={goals}>{goal => {
                  const subset = workoutSet(data, current.solved, goal);
                  return <Show when={subset.length}><button onClick={() => show(subset)}>{goal} · {subset.length}</button></Show>;
                }}</For>
                <button onClick={() => setTraining(undefined)}>New report</button>
              </>
            );
          }}</Show>
        }>{step => {
          const { item } = step;
          const best = item.answers[0];
          if (!best) throw new Error("Missing workout answer.");
          return (
            <>
              <div class={styles.summary}><strong>{item.phase}</strong>{step.index + 1} / {step.set.length}</div>
              <small>Move {String(item.game.position.fullmove)} · You played {item.played}</small>
              <strong role="status">{message() || (solved() ? "Solved" : item.goal)}</strong>
              <Show when={hint() || solved()}>
                <span>{hint() === 1 && !solved() ? "Move from " + squareName(best.move.from)
                  : "Engine choice · " + notation(item.game, best.move)}</span>
              </Show>
              <Show when={solved()}>
                <small>After {item.played} · {item.reply}</small>
              </Show>
              <div class={common.row}>
                <Show when={!solved() && hint() < 2}>
                  <button onClick={() => setHint(hint() + 1)}>{hint() ? "Show move" : "Hint"}</button>
                </Show>
                <button class={solved() ? common.primary : ""} onClick={advance}>
                  {solved() ? step.index + 1 === step.set.length ? "Finish" : "Next" : "Skip"}
                </button>
              </div>
              <button onClick={restore}>Back to report</button>
            </>
          );
        }}</Show>
      </ToolPanel>
    );
  }

  function shortcut() {
    if (!active() || solved()) advance();
  }

  return { Panel, answer, shortcut, solved };
}
