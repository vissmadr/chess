import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { defaultProgram, passes, programMix } from "../../program.ts";
import type { Program, ProgramPuzzle, ProgramSetup, ProgramStep } from "../../program.ts";
import { ProfileChanged, requestProgram } from "../local-progress";
import { PuzzleScores } from "../stats/PuzzleScores";
import { RatingFilters } from "./PuzzleFilters";
import { ErrorNotice } from "../ErrorNotice";
import type { Progress } from "../progress";
import filters from "./PuzzleFilters.module.css";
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
  const { size, daily, repertoire, min, max, popular } = props.initial;
  const [setup, setSetup] = createSignal<ProgramSetup>({ size, daily, repertoire, min, max, popular });
  const days = () => Math.ceil(setup().size * passes / setup().daily);

  function change(values: Partial<ProgramSetup>) {
    props.clearError();
    setSetup(previous => ({ ...previous, ...values }));
  }

  return (
    <section class={game.stack} aria-label="New program" inert={props.busy}>
      <strong>Woodpecker</strong>
      <label class={`${game.slider} ${styles.balance}`}>
        <span>Repertoire <strong>{setup().repertoire}%</strong></span>
        <span><strong>{100 - setup().repertoire}%</strong> Endgames</span>
        <input type="range" min="0" max="100" step="10" value={setup().repertoire}
          aria-label="Repertoire share" aria-valuetext={`${setup().repertoire}% repertoire, ${100 - setup().repertoire}% endgames`}
          onInput={event => change({ repertoire: event.currentTarget.valueAsNumber })} />
        <For each={programMix(setup())}>{source => <small>{source.count} puzzles</small>}</For>
      </label>
      <div class={filters.body}><RatingFilters value={setup()} change={change} /></div>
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
      <small>Both colors · {passes} passes · ~{days()} days</small>
      <button class={props.error ? game.errorBorder : game.primary} onClick={() => props.start(setup())}>
        {props.building ? "Building set…" : "Start program"}
      </button>
    </section>
  );
}

function Report(props: { program: Program }) {
  const program = () => props.program;
  const pass = () => Math.min(passes, Math.floor(program().done / program().size) + 1);
  const completed = () => program().next ? program().done % program().size : program().done;
  const goal = () => program().next ? program().size : program().size * passes;
  return (
    <section class={game.panel} aria-label="Program progress">
      <h2>Woodpecker <small>Started {new Date(program().started * 1000).toLocaleDateString()}</small></h2>
      <div class={styles.report}>
        <div>
          <strong role="status">{program().next ? `Pass ${pass()} of ${passes}` : "Program complete"}</strong>
          <span>{completed()} / {goal()}</span>
        </div>
        <progress aria-label={program().next ? "Pass progress" : "Program progress"} value={completed()} max={goal()} />
        <div>
          <span>{program().today >= program().daily ? "Daily goal met" : "Today"}</span>
          <span>{program().today} / {program().daily}</span>
        </div>
        <progress aria-label="Daily goal" value={program().today} max={program().daily} />
      </div>
      <Show when={program().next}>
        <small>{program().done} / {program().size * passes} completed</small>
      </Show>
      <Show when={program().rounds.length}>
        <PuzzleScores rows={program().rounds} group="Pass" />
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
  const synced = () => progress.synced() && !progress.stale();
  const busy = () => !synced() || !!request();
  const ready = () => !busy() && !error() && !ending() && !creating();
  const canAdvance = () => ready() && !!program()?.next && !onCurrentStep();

  function nextLabel(data: Program) {
    if (!active()) return "Resume program";
    if (!onCurrentStep() && data.done % data.size === 0) return "Start pass " + (data.done / data.size + 1);
    return "Next puzzle";
  }

  function advance() {
    const data = program();
    if (!data?.next || !canAdvance()) return;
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
      if (starting && data?.next) choose(data.next, { id: data.id, step: data.done });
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
    if (!visible() || !synced()) return;
    progress.today();
    controller = new AbortController();
    void load();
    onCleanup(() => {
      controller.abort();
      setRequest(undefined);
    });
  });

  function ProgramReport() {
    return (
      <Show when={visible() && report()}>{data => <Report program={data()} />}</Show>
    );
  }

  function Controls() {
    onCleanup(() => setEnding(false));
    const showSetup = () => program() === null || creating();
    return (
      <div class={game.stack} aria-busy={!!request()}>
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
            <button class={game.primary} disabled={!canAdvance()} aria-keyshortcuts={canAdvance() ? "S" : undefined}
              title={canAdvance() ? nextLabel(data()) + " (S)" : undefined} onClick={advance}>
              {nextLabel(data())}
            </button>
          </Show>
        )}</Show>
        <Show when={report()}>{data => (
          <details class={styles.details} onToggle={event => {
            if (!event.currentTarget.open) setEnding(false);
          }}>
            <summary>Program details</summary>
            <div class={styles.mix}>
              <For each={data().topics}>{topic => (
                <div><span>{topic.name}</span><strong>{topic.count}</strong></div>
              )}</For>
            </div>
            <small>Rating {data().min} – {data().max} · Both colors{data().popular && " · Popular only"}</small>
            <Show when={data().next}>
              <Show when={ending()} fallback={
                <button disabled={!ready()} onClick={() => setEnding(true)}>End program</button>
              }>
                <small>End this set early? Saved results stay in Stats.</small>
                <div class={game.pair}>
                  <button onClick={() => setEnding(false)}>Cancel</button>
                  <button disabled={busy()} onClick={() => load({ end: data().id })}>End now</button>
                </div>
              </Show>
            </Show>
          </details>
        )}</Show>
      </div>
    );
  }

  return { Controls, ProgramReport, advance, active, onCurrentStep };
}
