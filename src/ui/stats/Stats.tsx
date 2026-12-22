import { batch, createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy, maxChartBars, periods } from "../../progress.ts";
import type { Period, Stats } from "../../progress.ts";
import { Calendar, sameMonth } from "./Calendar";
import { fetchStats, ProfileChanged, selectProfile } from "../local-progress";
import type { Progress } from "../progress";
import { Icon } from "../Icon";
import { PanelSpinner, ToolPanel } from "../ToolPanel";
import { TrainingChart } from "./TrainingChart";
import { ErrorNotice } from "../ErrorNotice";
import styles from "./Stats.module.css";

function Summary(props: { stats: Stats; period: Period }) {
  const puzzles = () => props.stats.puzzles;
  const coordinateTotal = () => props.stats.coordinates.reduce((total, row) => total + row.correct + row.missed, 0);
  return (
    <div class={styles.summary}>
      <strong>Puzzles <span>{puzzles().attempts}</span></strong>
      <div>New <span>{puzzles().attempts - puzzles().repeats}</span></div>
      <div>Repeated <span>{puzzles().repeats}</span></div>
      <div>Solves <span>{puzzles().solved}</span></div>
      <div>Misses <span>{puzzles().attempts - puzzles().solved}</span></div>
      <div>Accuracy <span>{accuracy(puzzles().solved, puzzles().attempts)}</span></div>
      <div>Average time <span>{puzzles().solved ? (puzzles().averageMs / 1000).toFixed(1) + " s" : "—"}</span></div>
      <Show when={props.stats.chart.length}>
        <TrainingChart bars={props.stats.chart} period={props.period} kind="puzzles" />
      </Show>
      <strong>Drills <span>{props.stats.drills}</span></strong>
      <Show when={props.stats.chart.length}>
        <TrainingChart bars={props.stats.chart} period={props.period} kind="drills" />
      </Show>
      <strong>Repertoire <span>{props.stats.repertoire}</span></strong>
      <Show when={props.stats.chart.length}>
        <TrainingChart bars={props.stats.chart} period={props.period} kind="repertoire" />
      </Show>
      <strong>Coordinates <span>{coordinateTotal()}</span></strong>
      <Show when={props.stats.chart.length}>
        <TrainingChart bars={props.stats.chart} period={props.period} kind="coordinates" />
      </Show>
    </div>
  );
}

const defaultPeriod = "7 days";

function emptyStats(today: Date): Stats {
  const days = maxChartBars[defaultPeriod];
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1);
  const chart = Array.from({ length: days }, () => {
    const from = date.getTime() / 1000;
    const to = date.setDate(date.getDate() + 1) / 1000;
    return { from, to, attempts: 0, solved: 0, drills: 0, repertoire: 0, correct: 0, missed: 0 };
  });
  return {
    puzzles: { attempts: 0, solved: 0, repeats: 0, averageMs: 0 },
    drills: 0, repertoire: 0, coordinates: [], chart, activity: [],
  };
}

export function StatsPanel(props: { progress: Progress }) {
  const { profile, today, synced, unsaved, flush, stale, setStale } = props.progress;
  const [open, setOpen] = createSignal(window.matchMedia("(min-width: 75rem) and (min-height: 41rem)").matches);
  const [period, setPeriod] = createSignal<Period>(defaultPeriod);
  const [selected, setSelected] = createSignal<Date>();
  const date = () => selected() ?? today();
  const [stats, setStats] = createSignal<{ period: Period; date: Date; data: Stats }>();
  const [failed, setFailed] = createSignal(false);
  const displayedPeriod = () => stats()?.period ?? period();
  const requestedMonth = () => period() === "Calendar" && !failed() ? date() : stats()?.date ?? today();
  const [retry, refresh] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [selecting, setSelecting] = createSignal(false);
  const [fileError, setFileError] = createSignal(profile === undefined ? "Could not open the saved stats file." : "");
  const canSelect = () => !stale() && synced() && !selecting();

  function selectPeriod(next: Period) {
    batch(() => {
      if (next === "Calendar" && displayedPeriod() !== next) setSelected(undefined);
      if (next === period() && failed()) refresh(n => n + 1);
      setPeriod(next);
    });
  }

  function stepMonth(offset: number) {
    const base = requestedMonth();
    const next = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    if (failed() && period() === "Calendar" && sameMonth(next, date())) {
      refresh(n => n + 1);
      return;
    }
    batch(() => {
      setSelected(sameMonth(next, today()) ? undefined : next);
      setPeriod("Calendar");
    });
  }

  createEffect(() => {
    if (!profile || !open() || stale()) return;
    props.progress.revision();
    retry();
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    const requested = period();
    const day = requested === "Calendar" ? date() : today();
    fetchStats(requested, day, signal).then(data => {
      if (!signal.aborted) setStats({ period: requested, date: day, data });
    }).catch(error => {
      if (signal.aborted) return;
      if (error instanceof ProfileChanged) setStale(true);
      console.error(error);
      setFailed(true);
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    onCleanup(() => {
      controller.abort();
      setLoading(false);
    });
  });

  async function choose() {
    if (!canSelect()) return;
    setSelecting(true);
    setFileError("");
    try {
      if (await selectProfile()) location.reload();
    } catch (error) {
      setFileError(error instanceof Error ? error.message : "Could not select the stats file.");
    } finally {
      setSelecting(false);
    }
  }

  const recovery = createMemo(() => {
    if (stale()) return { message: "Profile changed.", label: "Reload", run: () => location.reload() };
    if (unsaved()) return { message: "Unsaved progress.", label: "Retry save", run: flush };
  });

  return (
    <ToolPanel title="Stats" enabled={open()} onToggle={() => setOpen(!open())}
      detail={<>
        <PanelSpinner />
        <small class={styles.name} title={profile?.name}>{profile?.name}</small>
      </>}
      action={<>
        <Show when={recovery()} fallback={
          <button class={styles.load} aria-label="Open or create stats file" title="Open or create stats file"
            disabled={!canSelect()} onClick={choose}>
            <Icon name="folder" />
          </button>
        } keyed>{action => (
          <>
            <button class={styles.load} aria-label={action.label} title={action.message + " " + action.label}
              data-recovery onClick={action.run}>
              <Icon name="undo" />
            </button>
            <ErrorNotice message={action.message} action={action} />
          </>
        )}</Show>
        <Show when={fileError()}><ErrorNotice message={fileError()} /></Show>
      </>}>
      <div class={styles.periods} aria-busy={loading() || selecting()}>
        <For each={periods}>{item => (
          <button disabled={!profile} aria-pressed={displayedPeriod() === item}
            onClick={() => selectPeriod(item)}>{item}</button>
        )}</For>
      </div>
      <Show when={!stale() && failed()}>
        <ErrorNotice message="Could not load stats." action={{ label: "Retry stats", run: () => refresh(n => n + 1) }} />
      </Show>
      <div class={styles.results} inert={!profile} aria-disabled={!profile}>
        <Show when={!profile}>
          <Summary stats={emptyStats(today())} period={defaultPeriod} />
        </Show>
        <Show when={stats()}>{last => (
          <Show when={last().period === "Calendar"}
            fallback={<Summary stats={last().data} period={last().period} />}>
            <Calendar date={last().date} today={today()} activity={last().data.activity}
              canAdvance={!sameMonth(requestedMonth(), today())} stepMonth={stepMonth} />
          </Show>
        )}</Show>
      </div>
    </ToolPanel>
  );
}
