import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { defaultProgram, passes, programTopics } from "../../program.ts";
import type { Program, ProgramPuzzle, ProgramSetup } from "../../program.ts";
import { accuracy, type ProgramStep, type PuzzleScore } from "../../progress.ts";
import { ProfileChanged, requestProgram } from "../local-progress";
import { RatingRange } from "./PuzzleFilters";
import { ErrorNotice } from "../ErrorNotice";
import type { Progress } from "../progress";
import { shortcutTitle } from "../hotkeys";
import { useShortcut } from "../ToolPanel";
import game from "../GameView.module.css";
import styles from "./Woodpecker.module.css";

function Setup(props: {
  initial: ProgramSetup;
  busy: boolean;
  building: boolean;
  error: string;
  start: (setup: ProgramSetup) => void;
  clearError: () => void;
}) {
  const { size, daily, repertoire, unrestricted, min, max } = props.initial;
  const [setup, setSetup] = createSignal<ProgramSetup>({ size, daily, repertoire, unrestricted, min, max });
  const percent = {
    Repertoire: () => setup().repertoire,
    Endgames: () => 100 - setup().repertoire - setup().unrestricted,
    Any: () => setup().unrestricted,
  };
  const days = () => Math.ceil(setup().size * passes / setup().daily);

  function change(values: Partial<ProgramSetup>) {
    props.clearError();
    setSetup(previous => ({ ...previous, ...values }));
  }

  function adjust(topic: typeof programTopics[number], value: number) {
    const remaining = 100 - value;
    if (topic === "Any") {
      change({ unrestricted: value, repertoire: Math.max(0, remaining - percent.Endgames()) });
      return;
    }
    const unrestricted = Math.min(percent.Any(), remaining);
    change({ unrestricted, repertoire: topic === "Repertoire" ? value : remaining - unrestricted });
  }

  return (
    <section class={game.stack} aria-label="New program" inert={props.busy}>
      <For each={programTopics}>{topic => (
        <label class={game.slider}>
          {topic} <strong>{percent[topic]()}%</strong>
          <input type="range" min="0" max="100" step="10" value={percent[topic]()}
            aria-label={topic} aria-valuetext={percent[topic]() + "%"}
            onInput={event => adjust(topic, event.currentTarget.valueAsNumber)} />
        </label>
      )}</For>
      <RatingRange value={setup()} change={change} />
      <label class={game.slider}>
        Puzzles per pass <strong>{setup().size}</strong>
        <input type="range" min="50" max="1050" step="50" value={setup().size}
          onInput={event => change({ size: event.currentTarget.valueAsNumber })} />
      </label>
      <label class={game.slider}>
        Daily goal <strong>{setup().daily}</strong>
        <input type="range" min="25" max="150" step="25" value={setup().daily}
          onInput={event => change({ daily: event.currentTarget.valueAsNumber })} />
      </label>
      <small>{passes} passes in ~{days()} days</small>
      <button class={props.error ? game.errorBorder : game.primary} onClick={() => props.start(setup())}>
        {props.building ? "Building set…" : "Start program"}
      </button>
    </section>
  );
}

function ProgressBar(props: { label: string; value: number; goal: number }) {
  return (
    <>
      <div>
        <span>{props.label}</span>
        <span>{props.value} / {props.goal}</span>
      </div>
      <progress aria-label={props.label} value={props.value} max={props.goal} />
    </>
  );
}

function PassScores(props: { rows: PuzzleScore[] }) {
  return (
    <table class={styles.scores} aria-label="Results by pass">
      <thead><tr><th>Pass</th><th>Solves</th><th>Misses</th><th>Accuracy</th><th aria-label="Average time">Avg.</th></tr></thead>
      <tbody>
        <For each={props.rows}>{(row, index) => (
          <tr>
            <th>{index() + 1}</th>
            <td>{row.solved}</td>
            <td>{row.attempts - row.solved}</td>
            <td>{accuracy(row.solved, row.attempts)}</td>
            <td>{row.solved ? (row.averageMs / 1000).toFixed(1) + " s" : "—"}</td>
          </tr>
        )}</For>
      </tbody>
    </table>
  );
}

function Report(props: { program: Program }) {
  const program = () => props.program;
  const pass = () => Math.min(passes, Math.floor(program().done / program().size) + 1);
  const completed = () => program().done - (pass() - 1) * program().size;
  return (
    <section class={game.stack} aria-label="Program progress">
      <div class={styles.report}>
        <ProgressBar label="Total" value={program().done} goal={program().size * passes} />
        <ProgressBar label={`Pass ${pass()} of ${passes}`} value={completed()} goal={program().size} />
        <ProgressBar label="Today" value={program().today} goal={program().daily} />
      </div>
      <Show when={!program().next}>
        <strong role="status">Program complete</strong>
      </Show>
      <Show when={program().rounds.length}>
        <PassScores rows={program().rounds} />
      </Show>
    </section>
  );
}

export function createWoodpecker(
  visible: () => boolean,
  progress: Progress,
  current: () => ProgramStep | undefined,
  choose: (next: ProgramPuzzle, step: ProgramStep) => void,
) {
  const [program, setProgram] = createSignal<Program | null>();
  const [request, setRequest] = createSignal<"loading" | "building">();
  const [error, setError] = createSignal("");
  const [creating, setCreating] = createSignal(false);
  const [ending, setEnding] = createSignal(false);
  const report = () => creating() ? undefined : program();
  const active = () => !!current() && current()?.id === report()?.id;
  const onCurrentStep = () => active() && current()?.step === program()?.done;
  const busy = () => !progress.synced() || !!request();
  const ready = () => !busy() && !error() && !ending() && !creating();
  const canAdvance = () => ready() && !!program()?.next && !onCurrentStep();

  function nextLabel(data: Program) {
    if (!active()) return "Resume program";
    if (!onCurrentStep() && data.done % data.size === 0) return "Start pass " + (data.done / data.size + 1);
    return "Next puzzle";
  }

  function advance() {
    const data = program();
    if (!data?.next || !("puzzle" in data.next) || !canAdvance()) return;
    choose(data.next, { id: data.id, step: data.done });
  }

  let controller: AbortController;
  async function load(action?: ProgramSetup | { end: number }) {
    const { signal } = controller;
    const starting = action && !("end" in action);
    setRequest(starting ? "building" : "loading");
    setError("");
    try {
      const data = await requestProgram(signal, action);
      if (signal.aborted) return;
      setProgram(data);
      setEnding(false);
      if (data?.next || action) setCreating(false);
      if (!data?.next) return;
      if ("missing" in data.next) {
        setError(`Puzzle ${data.next.missing} is unavailable. Restore the original catalog and reload the program.`);
      } else if (starting) choose(data.next, { id: data.id, step: data.done });
    } catch (error) {
      if (signal.aborted) return;
      if (error instanceof ProfileChanged) {
        progress.setStale(true);
        return;
      }
      console.error(error);
      setError(error instanceof Error ? error.message : "Could not load program.");
    } finally {
      if (!signal.aborted) setRequest(undefined);
    }
  }

  createEffect(() => {
    if (!visible() || !progress.synced()) return;
    progress.today();
    controller = new AbortController();
    void load();
    onCleanup(() => {
      controller.abort();
      setRequest(undefined);
    });
  });

  function Controls() {
    const shortcut = useShortcut();
    onCleanup(() => setEnding(false));
    const showSetup = () => program() === null || creating();
    return (
      <div class={`${game.stack} ${styles.controls}`} aria-busy={!!request()}>
        <Show when={error()}><ErrorNotice message={error()} /></Show>
        <Show when={!showSetup() && (program() === undefined || error())}>
          <button class={error() ? game.errorBorder : undefined} disabled={busy()} onClick={() => load()}>
            {error() ? "Reload program" : "Loading program…"}
          </button>
        </Show>
        <Show when={showSetup()}>
          <Setup initial={program() ?? defaultProgram} busy={busy()} building={request() === "building"}
            start={load} error={error()} clearError={() => setError("")} />
          <Show when={creating()}>
            <button disabled={!!request()} onClick={() => {
              setError("");
              setCreating(false);
            }}>Back</button>
          </Show>
        </Show>
        <Show when={!error() && report()}>{data => (
          <Show when={data().next} fallback={
            <button disabled={!ready()} class={game.primary} onClick={() => setCreating(true)}>New program</button>
          }>
            <button class={game.primary} disabled={!canAdvance()}
              aria-keyshortcuts={canAdvance() ? shortcut("Start / Advance") : undefined}
              title={canAdvance() ? shortcutTitle(nextLabel(data()), shortcut("Start / Advance")) : undefined} onClick={advance}>
              {nextLabel(data())}
            </button>
          </Show>
        )}</Show>
        <Show when={report()}>{data => (
          <>
            <Report program={data()} />
            <div class={styles.mix}>
              <For each={data().topics}>{topic => (
                <div><span>{topic.name}</span><strong>{topic.count}</strong></div>
              )}</For>
              <div><span>Started</span><strong>{new Date(data().started * 1000).toLocaleDateString()}</strong></div>
              <div><span>Rating</span><strong>{data().min} – {data().max}</strong></div>
            </div>
            <Show when={data().next}>
              <Show when={ending()} fallback={
                <button disabled={busy()} onClick={() => setEnding(true)}>End program</button>
              }>
                <div class={game.pair}>
                  <button onClick={() => setEnding(false)}>Cancel</button>
                  <button class={game.confirm} disabled={busy()} onClick={() => load({ end: data().id })}>Confirm</button>
                </div>
              </Show>
            </Show>
          </>
        )}</Show>
      </div>
    );
  }

  return { Controls, advance, active, onCurrentStep, busy, canAdvance };
}
