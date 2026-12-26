import { createEffect, createMemo, createSignal, For, on, onCleanup, Show } from "solid-js";
import type { Evaluate } from "../../engines/types.ts";
import { gameResult, readGames } from "../../pgn.ts";
import type { RecordedGame } from "../../pgn.ts";
import { createGame, lastMoveText, notation, squareName, uci } from "../../rules/index.ts";
import type { Color, Game } from "../../rules/index.ts";
import { ErrorNotice } from "../ErrorNotice";
import { ToolPanel } from "../ToolPanel";
import { readAnalysis, writeAnalysis } from "./analysis-file.ts";
import type { Archive } from "./analysis-file.ts";
import { AnalysisInsights } from "./AnalysisInsights";
import { buildReport, decisions, goals, practiceSet } from "./analysis-report.ts";
import type { Exercise, Report } from "./analysis-report.ts";
import common from "../GameView.module.css";
import styles from "./Analysis.module.css";

type Training = { report: Report; solved: ReadonlySet<Exercise>; archive: Archive | undefined };

function download(archive: Archive, report: Report) {
  const blob = new Blob([writeAnalysis(archive, report.scores)], { type: "application/json" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "analysis.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export type AnalysisStep = Readonly<{ set: readonly Exercise[]; index: number; item: Exercise }>;

export function createAnalysis(evaluate: () => Evaluate, line: () => readonly Game[], side: () => Color,
  active: () => AnalysisStep | undefined, start: (step: AnalysisStep) => void, restore: () => void, evaluatePosition: (game: Game) => void) {
  const [training, setTraining] = createSignal<Training>();
  const [source, setSource] = createSignal<{ games: RecordedGame[]; pgn: string }>();
  const [draft, setDraft] = createSignal("");
  const [invalid, setInvalid] = createSignal(false);
  const pasted = createMemo(() => draft().trim());
  const isFen = () => /^[a-zA-Z1-8]+\/[a-zA-Z1-8]+\//.test(pasted());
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

  const names = createMemo(() => {
    const counts = new Map<string, number>();
    for (const { white, black } of source()?.games ?? []) {
      for (const name of [white, black]) {
        if (name && name !== "?") counts.set(name, (counts.get(name) ?? 0) + 1);
      }
    }
    return [...counts].sort((a, b) => b[1] - a[1]).map(([name]) => name);
  });

  function openReport(report: Report, archive?: Archive) {
    setView(report.games >= 3 ? "Patterns" : "Practice");
    setTraining({ report, archive, solved: new Set<Exercise>() });
  }

  function editDraft(text: string) {
    setDraft(text);
    setInvalid(false);
    setError(undefined);
  }

  function importGames(pgn: string) {
    setSource({ games: readGames(pgn), pgn });
    setPlayer(names()[0] ?? "");
    editDraft("");
  }

  function importText() {
    const text = pasted();
    try {
      if (new Blob([text]).size > 2_000_000) throw new Error("Enter up to 2 MB of PGN or FEN.");
      if (!isFen()) return importGames(text);
      const game = createGame(text);
      editDraft("");
      setSource(undefined);
      setPlayer("");
      evaluatePosition(game);
    } catch (reason) {
      setInvalid(true);
      setError({ message: reason instanceof Error ? reason.message : "Could not read PGN or FEN." });
    }
  }

  async function importFile(file: File) {
    setError(undefined);
    const controller = new AbortController();
    request = controller;
    setBusy("Reading file");
    try {
      const saved = file.name.toLowerCase().endsWith(".json");
      const limit = saved ? 6 : 2;
      if (file.size > limit * 1_000_000) throw new Error(`Choose a file up to ${limit} MB.`);
      const text = await file.text();
      if (controller.signal.aborted) return;

      if (saved) {
        const { games, report, archive } = readAnalysis(text);
        editDraft("");
        setSource({ games, pgn: archive.pgn });
        setPlayer(archive.player);
        setColor(archive.side);
        setMilliseconds(archive.milliseconds);
        openReport(report, archive);
        return;
      }

      importGames(text);
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError({ message: reason instanceof Error ? reason.message : "Could not read file." });
    } finally {
      if (request === controller) cancel();
    }
  }

  async function review() {
    const last = line().at(-1);
    const result = last ? gameResult(last) : "*";
    const imported = source();
    const games = imported?.games ?? [{ white: "", black: "", line: line(), result, date: "", link: "" }];
    const selected = color() ?? side();
    const input = decisions(games, player(), selected);
    const archive = imported && { pgn: imported.pgn, player: player(), side: selected, milliseconds: milliseconds() };
    if (!input.moves.length) return setError({ message: "No moves to review for this player." });
    const controller = new AbortController();
    request = controller;
    setError(undefined);
    try {
      const report = await buildReport(input, evaluate(), controller.signal,
        (done, total) => setBusy(`${done} / ${total} positions`), milliseconds());
      if (!controller.signal.aborted) openReport(report, archive);
    } catch {
      if (!controller.signal.aborted) setError({ message: "Analysis failed. Try again." });
    } finally {
      if (controller === request) cancel();
    }
  }

  function show(set: readonly Exercise[], index = 0) {
    const item = set[index];
    if (item) start({ set, index, item });
  }

  createEffect(on(active, () => {
    setHint(0);
    setMessage("");
  }));

  function answer(next: Game) {
    const step = active();
    if (!step || !next.lastMove || solved()) return;
    const current = training();
    if (!current) throw new Error("Missing analysis report.");
    const { item } = step;
    const move = uci(next.lastMove);
    if (next.result !== "Checkmate" && !item.answers.some(candidate => uci(candidate.move) === move)) {
      setMessage(lastMoveText(next) + " · Try again");
      return "failure";
    }
    setTraining({ ...current, solved: new Set(current.solved).add(item) });
    setMessage(lastMoveText(next) + " · Correct");
    return "success";
  }

  function advance() {
    const step = active();
    if (!step) {
      const current = training();
      if (current) show(practiceSet(current.report, current.solved));
      else if (!busy() && pasted()) importText();
      else if (!busy()) void review();
    } else if (step.index + 1 < step.set.length) show(step.set, step.index + 1);
    else restore();
  }

  function Setup() {
    let file!: HTMLInputElement;
    onCleanup(cancel);
    return (
      <>
        <div class={common.row}>
          <button aria-pressed={!source()} disabled={!!busy()}
            onClick={() => { editDraft(""); setSource(undefined); setPlayer(""); }}>Current game</button>
          <button aria-pressed={!!source()} disabled={!!busy()} onClick={() => file.click()}>Import PGN / report</button>
          <input hidden ref={file} type="file" accept=".pgn,.json" onChange={event => {
            const selected = event.currentTarget.files?.[0];
            if (selected) void importFile(selected);
            event.currentTarget.value = "";
          }} />
        </div>
        <textarea aria-label="PGN or FEN" placeholder="Paste PGN or FEN" rows="3" spellcheck={false}
          disabled={!!busy()} value={draft()} aria-invalid={invalid()} onInput={event => editDraft(event.currentTarget.value)} />
        <Show when={source()?.games.length}>
          <label class={styles.summary}>{source()?.games.length} imported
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
          <button class={common.primary} disabled={!pasted() && !source() && line().length < 2}
            onClick={advance}>{pasted() ? isFen() ? "Open in Evaluation" : "Import PGN" : "Build report"}</button>
        }>
          <div class={styles.summary} aria-busy="true">{busy()}<button onClick={cancel}>Cancel</button></div>
        </Show>
        <small>Import up to 50 games or reopen a saved report. All analysis runs locally.</small>
      </>
    );
  }

  function Panel() {
    return (
      <ToolPanel title="Analysis">
        <Show when={error()} keyed>{issue => <ErrorNotice message={issue.message} />}</Show>
        <Show when={active()} keyed fallback={
          <Show when={training()} keyed fallback={<Setup />}>{current => {
            const data = current.report;
            const set = practiceSet(data, current.solved);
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
                  <AnalysisInsights report={data} patterns={view() === "Patterns"} solved={current.solved} start={show} />
                }>
                  <small>Missed chances / moves reviewed</small>
                  <For each={data.rows}>{row => {
                    const subset = practiceSet(data, current.solved, row.phase);
                    return (
                      <button class={styles.phase} disabled={!subset.length} onClick={() => show(subset)}>
                        <span class={styles.summary}>{row.phase}<span>{row.misses} / {row.total}</span></span>
                        <span class={styles.track}><span style={{ width: 100 * row.misses / (row.total || 1) + "%" }} /></span>
                      </button>
                    );
                  }}</For>
                  <Show when={set[0]} fallback={<strong>{data.exercises.length ? "Practice complete" : "No missed chances found"}</strong>}>
                    {first => <>
                      <small>Focus · {first().phase}</small>
                      <button class={common.primary} onClick={advance}>Start practice · {set.length}</button>
                    </>}
                  </Show>
                  <For each={goals}>{goal => {
                    const subset = practiceSet(data, current.solved, goal);
                    return <Show when={subset.length}><button onClick={() => show(subset)}>{goal} · {subset.length}</button></Show>;
                  }}</For>
                </Show>
              </>
            );
          }}</Show>
        }>{step => {
          const { item } = step;
          const best = item.answers[0];
          if (!best) throw new Error("Missing analysis answer.");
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
              <div class={common.pair}>
                <button disabled={solved() || hint() >= 2} onClick={() => setHint(hint() + 1)}>
                  {hint() ? "Show move" : "Hint"}
                </button>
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
