import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { defaultProgram, endings, passes, programMix } from "../program.ts";
import type { Program, ProgramPuzzle, ProgramSetup, ProgramStep } from "../program.ts";
import { requestProgram } from "./local-progress";
import { RatingFilters } from "./PuzzleFilters";
import type { createProgress } from "./Stats";
import filters from "./PuzzleFilters.module.css";
import game from "./GameView.module.css";
import styles from "./Woodpecker.module.css";

function Mix(props: { setup: ProgramSetup }) {
  return (
    <div class={styles.mix}>
      <For each={programMix(props.setup)}>{source => (
        <div><span>{source.name}</span><strong>{source.count}</strong></div>
      )}</For>
    </div>
  );
}

function Setup(props: {
  initial: ProgramSetup;
  loading: boolean;
  error: string;
  start: (setup: ProgramSetup) => void;
  clearError: () => void;
}) {
  const { size, daily, opening, ending, min, max, popular } = props.initial;
  const [setup, setSetup] = createSignal<ProgramSetup>({ size, daily, opening, ending, min, max, popular });
  const days = () => Math.ceil(setup().size * passes / setup().daily);

  function change(values: Partial<ProgramSetup>) {
    props.clearError();
    setSetup(previous => ({ ...previous, ...values }));
  }

  return (
    <section class={game.stack} aria-label="New program" inert={props.loading}>
      <label class={game.slider}>
        Personal Opening <strong>{setup().opening}%</strong>
        <input type="range" min="0" max="100" step="10" value={setup().opening}
          onInput={event => change({ opening: event.currentTarget.valueAsNumber })} />
      </label>
      <Show when={setup().opening < 100}>
        <select class={game.picker} aria-label="Endgames" onChange={event => {
          const ending = endings[event.currentTarget.selectedIndex];
          if (ending) change({ ending });
        }}>
          <For each={endings}>{ending => <option selected={ending === setup().ending}>{ending}</option>}</For>
        </select>
      </Show>
      <Mix setup={setup()} />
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
      <small>Both colors · {passes} passes of the same set · ~{days()} days</small>
      <Show when={props.error}><small role="alert">{props.error}</small></Show>
      <button class={props.error ? game.errorBorder : game.primary} onClick={() => props.start(setup())}>
        {props.loading ? "Building set…" : "Start program"}
      </button>
    </section>
  );
}

function Report(props: { program: Program }) {
  const program = () => props.program;
  const pass = () => Math.min(passes, Math.floor(program().done / program().size) + 1);
  const solved = () => program().next ? program().done % program().size : program().done;
  const goal = () => program().next ? program().size : program().size * passes;
  return (
    <section class={styles.report} aria-label="Program progress">
      <div>
        <strong role="status">{program().next ? `Pass ${pass()} of ${passes}` : "Program complete"}</strong>
        <span>{solved()} / {goal()}</span>
      </div>
      <progress aria-label={program().next ? "Pass progress" : "Program progress"} value={solved()} max={goal()} />
      <div>
        <span>{program().today >= program().daily ? "Daily goal met" : "Today"}</span>
        <span>{program().today} / {program().daily}</span>
      </div>
      <progress aria-label="Daily goal" value={program().today} max={program().daily} />
      <Show when={program().rounds.length}>
        <table aria-label="Results by pass">
          <thead><tr><th>Pass</th><th>Solved</th><th>Clean</th><th>Avg. clean</th></tr></thead>
          <tbody>
            <For each={program().rounds}>{(row, index) => (
              <tr>
                <th>{index() + 1}</th><td>{row.solved}</td><td>{Math.round(row.clean * 100 / row.solved)}%</td>
                <td>{row.clean ? (row.averageMs / 1000).toFixed(1) + " s" : "—"}</td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </Show>
    </section>
  );
}

export function createWoodpecker(
  visible: () => boolean,
  progress: ReturnType<typeof createProgress>,
  current: () => ProgramStep | undefined,
  choose: (next: ProgramPuzzle, step: ProgramStep) => void,
) {
  const [program, setProgram] = createSignal<Program | null>();
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const [creating, setCreating] = createSignal(false);
  const [ending, setEnding] = createSignal(false);
  const active = () => !!current() && current()?.id === program()?.id;
  const onCurrentStep = () => active() && current()?.step === program()?.done;
  const ready = () => progress.synced() && !loading() && !error() && !ending() && !creating();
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
    setLoading(true);
    setError("");
    try {
      const data = await requestProgram(signal, action);
      if (signal.aborted) return;
      setProgram(data);
      setEnding(false);
      if (data?.next || action) setCreating(false);
      if (action && data?.next && !("end" in action)) choose(data.next, { id: data.id, step: data.done });
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      setError(error instanceof Error ? error.message : "Could not load program.");
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }

  createEffect(() => {
    if (!visible() || !progress.synced()) return;
    progress.today();
    controller = new AbortController();
    void load();
    onCleanup(() => controller.abort());
  });

  function Controls() {
    return (
      <div class={game.stack} aria-busy={loading()}>
        <Show when={error() && !creating() && program() !== null}>
          <small role="alert">{error()}</small>
          <button class={game.errorBorder} onClick={() => load()}>Reload program</button>
        </Show>
        <Show when={program() === null || creating()}>
          <Setup initial={program() ?? defaultProgram} loading={loading() || !progress.synced()}
            start={load} error={error()} clearError={() => setError("")} />
          <Show when={creating()}>
            <button disabled={loading()} onClick={() => {
              setError("");
              setCreating(false);
            }}>Back</button>
          </Show>
        </Show>
        <Show when={!creating() && program()}>{data => (
          <>
            <Report program={data()} />
            <Show when={data().next} fallback={
              <button disabled={!ready()} class={game.primary} onClick={() => setCreating(true)}>New program</button>
            }>
              <button class={game.primary} disabled={!canAdvance()} aria-keyshortcuts={canAdvance() ? "S" : undefined}
                title={canAdvance() ? nextLabel(data()) + " (S)" : undefined} onClick={advance}>
                {nextLabel(data())}
              </button>
            </Show>
            <details class={styles.details} onToggle={event => {
              if (!event.currentTarget.open) setEnding(false);
            }}>
              <summary>Program details</summary>
              <Mix setup={data()} />
              <small>Rating {data().min} – {data().max} · Both colors{data().popular && " · Popular only"}</small>
              <small>Started {new Date(data().started * 1000).toLocaleDateString()} · {data().done} / {data().size * passes} solved</small>
              <Show when={data().next}>
                <Show when={ending()} fallback={
                  <button disabled={!ready()} onClick={() => setEnding(true)}>End program</button>
                }>
                  <small>End this set early? Saved results stay in Stats.</small>
                  <div class={game.pair}>
                    <button onClick={() => setEnding(false)}>Cancel</button>
                    <button disabled={loading() || !progress.synced()} onClick={() => load({ end: data().id })}>End now</button>
                  </div>
                </Show>
              </Show>
            </details>
          </>
        )}</Show>
      </div>
    );
  }

  return { Controls, advance, active, onCurrentStep };
}
