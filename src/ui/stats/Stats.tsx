import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy, currentHourStart, maxChartBars, periods } from "../../progress.ts";
import type { Period, Stats } from "../../progress.ts";
import game from "../GameView.module.css";
import { fetchStats, type LoadedStats, ProfileChanged, selectProfile } from "../local-progress";
import type { Progress } from "../progress";
import { Icon } from "../Icon";
import { PanelSpinner } from "../ToolPanel";
import { TrainingChart } from "./TrainingChart";
import { ErrorNotice } from "../ErrorNotice";
import styles from "./Stats.module.css";

function Summary(props: { stats: Stats; period: Period }) {
  const puzzles = () => props.stats.puzzles;
  return (
    <div class={styles.summary}>
      <strong>Puzzles <span>{puzzles().attempts}</span></strong>
      <div>New <span>{puzzles().attempts - puzzles().repeats}</span></div>
      <div>Repeated <span>{puzzles().repeats}</span></div>
      <div>Solves <span>{puzzles().solved}</span></div>
      <div>Misses <span>{puzzles().attempts - puzzles().solved}</span></div>
      <div>Accuracy <span>{accuracy(puzzles().solved, puzzles().attempts)}</span></div>
      <div>Average time <span>{puzzles().solved ? (puzzles().averageMs / 1000).toFixed(1) + " s" : "—"}</span></div>
      <TrainingChart bars={props.stats.chart} period={props.period} kind="puzzles" />
      <strong>End Games <span>{props.stats.drills}</span></strong>
      <TrainingChart bars={props.stats.chart} period={props.period} kind="drills" />
      <strong>Repertoire <span>{props.stats.repertoire}</span></strong>
      <TrainingChart bars={props.stats.chart} period={props.period} kind="repertoire" />
      <strong>Coordinates <span>{props.stats.coordinates}</span></strong>
      <TrainingChart bars={props.stats.chart} period={props.period} kind="coordinates" />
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
    drills: 0, repertoire: 0, coordinates: 0, chart,
  };
}

export function StatsPanel(props: { progress: Progress }) {
  const { profile, today, synced, unsaved, flush, stale, setStale } = props.progress;
  const [period, setPeriod] = createSignal<Period>(defaultPeriod);
  const [stats, setStats] = createSignal<LoadedStats>();
  const [failed, setFailed] = createSignal(false);
  const displayedPeriod = () => stats()?.period ?? period();
  const [retry, refresh] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [selecting, setSelecting] = createSignal(false);
  const [fileError, setFileError] = createSignal(profile === undefined ? "Could not open the saved stats file." : "");
  const canSelect = () => !stale() && synced() && !selecting();

  function selectPeriod(next: Period) {
    if (next === period() && failed()) refresh(n => n + 1);
    setPeriod(next);
  }

  createEffect(() => {
    if (!profile || stale()) return;
    props.progress.revision();
    if (period() === "Today") {
      const nextHour = currentHourStart(new Date()) + 3600000;
      const timer = window.setTimeout(() => refresh(n => n + 1), nextHour - Date.now());
      onCleanup(() => window.clearTimeout(timer));
    } else {
      today();
    }
    retry();
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    fetchStats(period(), signal).then(data => {
      if (!signal.aborted) setStats(data);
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
    <section class={game.panel} aria-label="Stats">
      <header class={styles.header} aria-busy={loading() || selecting()}>
        <div class={styles.periods} role="group" aria-label="Stats period">
          <For each={periods}>{item => (
            <button disabled={!profile} aria-pressed={displayedPeriod() === item}
              onClick={() => selectPeriod(item)}>{item === "7 days" ? "Weekly" : item}</button>
          )}</For>
        </div>
        <PanelSpinner />
        <small class={styles.name} title={profile?.name}>{profile?.name}</small>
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
      </header>
      <Show when={!stale() && failed()}>
        <ErrorNotice message="Could not load stats." action={{ label: "Retry stats", run: () => refresh(n => n + 1) }} />
      </Show>
      <div class={styles.results} inert={!profile} aria-disabled={!profile}>
        <Show when={!profile}>
          <Summary stats={emptyStats(today())} period={defaultPeriod} />
        </Show>
        <Show when={stats()?.data}>{data => <Summary stats={data()} period={displayedPeriod()} />}</Show>
      </div>
    </section>
  );
}
