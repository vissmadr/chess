import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import type { Analyze } from "../../engines/types.ts";
import { readGames } from "../../pgn.ts";
import type { RecordedGame } from "../../pgn.ts";
import { lastMoveText, notation, squareName, uci } from "../../rules/index.ts";
import type { Color, Game } from "../../rules/index.ts";
import { ErrorNotice } from "../ErrorNotice";
import { ToolPanel } from "../ToolPanel";
import { readWorkout, writeWorkout } from "./workout-file.ts";
import type { Archive } from "./workout-file.ts";
import { WorkoutInsights } from "./WorkoutInsights";
import { buildReport, decisions, goals, workoutSet } from "./workout-report.ts";
import type { Exercise, Report } from "./workout-report.ts";
import common from "../GameView.module.css";
import styles from "./Workout.module.css";

type Training = { report: Report; solved: ReadonlySet<Exercise>; archive: Archive | undefined };

function download(archive: Archive, report: Report) {
  const blob = new Blob([writeWorkout(archive, report.scores)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "workout.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
export type WorkoutStep = { training: Training; set: Exercise[]; index: number; item: Exercise };

export function createWorkout(analyze: Analyze, line: () => readonly Game[], side: () => Color,
  active: () => WorkoutStep | undefined, start: (step: WorkoutStep) => void, restore: () => void) {
  const [training, setTraining] = createSignal<Training>();
  const [source, setSource] = createSignal<RecordedGame[]>([]);
  const [pgn, setPgn] = createSignal("");
  const [milliseconds, setMilliseconds] = createSignal(2000);
  const [view, setView] = createSignal<"Practice" | "Patterns" | "Results">("Practice");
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
    setBusy("Reading file");
    try {
      if (file.name.toLowerCase().endsWith(".json")) {
        if (file.size > 6000000) throw new Error("Choose a workout under 6 MB.");
        const text = await file.text();
        if (controller.signal.aborted) return;
        const { games, report, archive } = readWorkout(text);
        setSource(games);
        setPgn(archive.pgn);
        setPlayer(archive.player);
        setColor(archive.side);
        setMilliseconds(archive.milliseconds);
        setView(report.games >= 3 ? "Patterns" : "Practice");
        setTraining({ report, archive, solved: new Set<Exercise>() });
        return;
      }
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
      setPgn(text);
      setPlayer([...names].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "");
      setTraining(undefined);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError({ message: reason instanceof Error ? reason.message : "Could not read file." });
    } finally {
      if (request === controller) cancel();
    }
  }

  async function review() {
    const last = line().at(-1);
    const winner = last?.position.turn === "white" ? "0-1" : "1-0";
    const result = last?.result === "Checkmate" ? winner : last?.result ? "1/2-1/2" : "*";
    const games = source().length ? source() : [{ white: "", black: "", line: line(), result, date: "", link: "" }];
    const selected = color() ?? side();
    const input = decisions(games, player(), selected);
    const archive = pgn() ? { pgn: pgn(), player: player(), side: selected, milliseconds: milliseconds() } : undefined;
    if (!input.moves.size) return setError({ message: "No moves to review for this player." });
    const controller = new AbortController();
    request = controller;
    setError(undefined);
    try {
      const result = await buildReport(input, analyze, controller.signal,
        (done, total) => setBusy(`${done} / ${total} positions`), milliseconds());
      if (!controller.signal.aborted) {
        setView(result.games >= 3 ? "Patterns" : "Practice");
        setTraining({ report: result, archive, solved: new Set<Exercise>() });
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
            onClick={() => { setSource([]); setPlayer(""); setPgn(""); }}>Current game</button>
          <button aria-pressed={!!source().length} disabled={!!busy()} onClick={() => file.click()}>Import PGN / report</button>
          <input hidden ref={file} type="file" accept=".pgn,.json" onChange={event => {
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
        <div class={styles.summary}>Per position
          <div class={common.row}>
            <For each={[1000, 2000]}>{ms => (
              <button disabled={!!busy()} aria-pressed={milliseconds() === ms}
                onClick={() => setMilliseconds(ms)}>{ms / 1000} s</button>
            )}</For>
          </div>
        </div>
        <Show when={busy()} fallback={
          <button class={common.primary} disabled={!source().length && line().length < 2}
            onClick={review}>Build report</button>
        }>
          <div class={styles.summary} aria-busy="true">{busy()}<button onClick={cancel}>Cancel</button></div>
        </Show>
        <small>Import up to 50 games or reopen a saved report. All analysis runs locally.</small>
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
                <Show when={current.archive}>{archive =>
                  <small>{archive().player || archive().side} · {archive().milliseconds / 1000} s per position</small>}
                </Show>
                <div class={common.pair}>
                  <Show when={current.archive}>{archive =>
                    <button onClick={() => download(archive(), data)}>Save report</button>}
                  </Show>
                  <button onClick={() => setTraining(undefined)}>New report</button>
                </div>
                <div class={common.choices}>
                  <For each={["Practice", "Patterns", "Results"] as const}>{name =>
                    <button aria-pressed={view() === name} onClick={() => setView(name)}>{name}</button>}
                  </For>
                </div>
                <Show when={view() === "Practice"} fallback={
                  <WorkoutInsights report={data} patterns={view() === "Patterns"} solved={current.solved} start={show} />
                }>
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
                </Show>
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
              <Show when={item.source.record.white && item.source.record.black}>
                <small>{item.source.record.white} – {item.source.record.black} · {item.source.record.date}</small>
              </Show>
              <small>Move {String(item.game.position.fullmove)} · You played {item.played}</small>
              <Show when={item.game.lastMove}><span>Opponent played {lastMoveText(item.game)}</span></Show>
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
