import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy, maxChartBars, periods } from "../progress.ts";
import type { Activity, Period, Result, Stats } from "../progress.ts";
import type { Bookmark } from "../practice-bookmark.ts";
import { fetchStats, localPlay, postProgress, ProfileChanged, selectProfile } from "./local-progress";
import type { Profile } from "./local-progress";
import { Icon } from "./Icon";
import { PuzzleScores } from "./PuzzleScores";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import { TrainingChart } from "./TrainingChart";
import game from "./GameView.module.css";
import styles from "./Stats.module.css";

function sameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function Calendar(props: { date: Date; today: Date; activity: Activity[] | undefined; select: (date: Date) => void }) {
  const [showAccuracy, setShowAccuracy] = createSignal(false);
  const year = () => props.date.getFullYear();
  const month = () => props.date.getMonth();
  const current = () => sameMonth(props.date, props.today);
  const length = () => new Date(year(), month() + 1, 0).getDate();
  const offset = () => (new Date(year(), month(), 1).getDay() + 6) % 7;
  const total = () => props.activity?.reduce((sum, item) => sum + item.puzzles, 0) ?? 0;
  const solves = () => props.activity?.reduce((sum, item) => sum + item.solved, 0) ?? 0;
  const monthName = createMemo(() => props.date.toLocaleDateString("en", { month: "long" }));
  const title = () => monthName() + " " + year();

  return (
    <section class={styles.calendar} aria-label="Training calendar">
      <div class={styles.navigation}>
        <button aria-label="Previous month" onClick={() => props.select(new Date(year(), month(), 0))}>‹</button>
        <strong>{title()}</strong>
        <button aria-label="Next month" disabled={current()}
          onClick={() => props.select(new Date(year(), month() + 1, 1))}>›</button>
      </div>
      <div class={game.pair} role="group" aria-label="Calendar metric">
        <button aria-pressed={!showAccuracy()} onClick={() => setShowAccuracy(false)}>Volume</button>
        <button aria-pressed={showAccuracy()} onClick={() => setShowAccuracy(true)}>Accuracy</button>
      </div>
      <div class={styles.days}>
        <For each={["M", "T", "W", "T", "F", "S", "S"]}>{label => <small>{label}</small>}</For>
        <For each={Array.from({ length: length() }, (_, i) => i + 1)}>{day => {
          const row = createMemo(() => props.activity?.find(item => item.day === day));
          const volume = () => row()?.puzzles ?? 0;
          const solved = () => row()?.solved ?? 0;
          const intensity = () => showAccuracy() ? solved() / volume() : Math.min(1, volume() / 150);
          const description = () => !props.activity ? day + " " + title()
            : `${day} ${title()}, ${volume()} puzzles, `
            + (volume() ? `${accuracy(solved(), volume())} accuracy, ` : "")
            + `${row()?.drills ?? 0} drills, `
            + `${row()?.repertoire ?? 0} repertoire lines, `
            + `${row()?.coordinates ?? 0} coordinates`;
          return (
            <button aria-label={description()} title={description()} aria-pressed={props.date.getDate() === day}
              aria-current={current() && props.today.getDate() === day ? "date" : undefined}
              disabled={current() && day > props.today.getDate()}
              class={!showAccuracy() && (row()?.drills || row()?.repertoire || row()?.coordinates) ? styles.other : undefined}
              style={{ "grid-column": day === 1 ? offset() + 1 : undefined, "--intensity": volume() ? 15 + intensity() * 85 + "%" : "0%" }}
              onClick={() => props.select(new Date(year(), month(), day))}>
              {day}
              <Show when={showAccuracy()}>
                <span>{volume() ? Math.round(solved() * 100 / volume()) + "%" : ""}</span>
              </Show>
            </button>
          );
        }}</For>
      </div>
      <Show when={!showAccuracy()}>
        <small class={styles.legend}><span>0</span><i />150+ puzzles <span>• Other training</span></small>
      </Show>
      <Show when={props.activity}>{days => (
        <small>
          {days().length} active {days().length === 1 ? "day" : "days"} ·{" "}
          {total()} {total() === 1 ? "puzzle" : "puzzles"}
          <Show when={total()}> · {accuracy(solves(), total())} accuracy</Show>
        </small>
      )}</Show>
      <strong>{props.date.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}</strong>
    </section>
  );
}

function Summary(props: { stats: Stats; pending: boolean; period: Period }) {
  const puzzles = () => props.stats.puzzles;
  const coordinateTotal = () => props.stats.coordinates.reduce((total, row) => total + row.correct + row.missed, 0);
  return (
    <div class={styles.summary} aria-busy={props.pending}>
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
      <Show when={props.stats.topics.length}>
        <strong>Woodpecker</strong>
        <PuzzleScores rows={props.stats.topics} group="Topic" />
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
      <table class={styles.scores}>
        <thead><tr><th>Side</th><th>Correct</th><th>Missed</th><th>Best/min</th></tr></thead>
        <tbody>
          <For each={["White", "Black"]}>{side => {
            const row = () => props.stats.coordinates.find(item => item.side === side.toLowerCase());
            return (
              <tr>
                <th>{side}</th><td>{row()?.correct ?? 0}</td><td>{row()?.missed ?? 0}</td>
                <td>{row()?.best ? row()?.best.toFixed(1) : "—"}</td>
              </tr>
            );
          }}</For>
        </tbody>
      </table>
    </div>
  );
}

function emptyStats(today: Date): Stats {
  const days = maxChartBars.Today;
  const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - days + 1);
  const chart = Array.from({ length: days }, () => {
    const from = date.getTime() / 1000;
    const to = date.setDate(date.getDate() + 1) / 1000;
    return { from, to, attempts: 0, solved: 0, drills: 0, repertoire: 0 };
  });
  return {
    puzzles: { attempts: 0, solved: 0, repeats: 0, averageMs: 0 },
    drills: 0, repertoire: 0, coordinates: [], chart, topics: [], activity: [],
  };
}

export function createProgress(profile: Profile | null | undefined) {
  const [open, setOpen] = createSignal(localPlay() && window.matchMedia("(min-width: 62rem)").matches);
  const [period, setPeriod] = createSignal<Period>("Today");
  const [today, setToday] = createSignal(new Date());
  const [selected, setSelected] = createSignal<Date>();
  const date = () => selected() ?? today();
  const [stats, setStats] = createSignal<{ period: Period; date: Date; data: Stats }>();
  const displayedPeriod = () => stats()?.period ?? period();
  const activity = () => {
    const last = stats();
    if (last && sameMonth(last.date, date())) return last.data.activity;
  };
  const select = (next: Date) => setSelected(next.toDateString() === today().toDateString() ? undefined : next);
  const [revision, refresh] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [unsaved, setUnsaved] = createSignal(false);
  const [synced, setSynced] = createSignal(true);
  const [stale, setStale] = createSignal(false);
  const [selecting, setSelecting] = createSignal(false);
  const [fileError, setFileError] = createSignal(profile === undefined && localPlay() ? "Could not open the saved stats file." : "");
  const canSelect = () => !stale() && synced() && !selecting();
  const pending: (Result | Bookmark)[] = [];
  let saving = false;

  createEffect(() => {
    if (!localPlay()) return;
    const now = today();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    onCleanup(() => window.clearTimeout(timer));
  });

  async function flush() {
    if (saving) return;
    saving = true;
    try {
      while (pending[0]) {
        await postProgress(pending[0]);
        pending.shift();
      }
      setUnsaved(false);
      setSynced(true);
      refresh(n => n + 1);
    } catch (error) {
      if (error instanceof ProfileChanged) setStale(true);
      console.error(error);
      setUnsaved(true);
    } finally {
      saving = false;
    }
  }

  function save(result: Result | Bookmark) {
    setSynced(false);
    pending.push(result);
    void flush();
  }

  createEffect(() => {
    if (!profile || !open()) return;
    revision();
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
      setStats(undefined);
      setFailed(true);
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    onCleanup(() => controller.abort());
  });

  async function choose() {
    if (!canSelect()) return;
    setSelecting(true);
    setFileError("");
    try {
      if (await selectProfile()) location.reload();
    } catch (error) {
      setOpen(true);
      setFileError(error instanceof Error ? error.message : "Could not select the stats file.");
    } finally {
      setSelecting(false);
    }
  }

  function Panel() {
    return (
      <ToolPanel title="Stats" enabled={open()} onToggle={() => setOpen(!open())}
        detail={<>
          <Show when={unsaved()} fallback={<PanelSpinner />}><small role="alert">Unsaved</small></Show>
          <small class={styles.name} title={profile?.name}>{profile?.name}</small>
        </>}
        action={
          <button class={styles.load} aria-label="Open or create stats file" title="Open or create stats file"
            disabled={!canSelect()} onClick={choose}>
            <Icon name="folder" />
          </button>
        }>
        <Show when={fileError()}><small role="alert">{fileError()}</small></Show>
        <div class={styles.periods} aria-busy={loading() || selecting()}>
          <For each={periods}>{item => (
            <button disabled={!profile} aria-pressed={displayedPeriod() === item} onClick={() => {
              if (item === "Calendar" && displayedPeriod() !== item) setSelected(undefined);
              setPeriod(item);
            }}>{item}</button>
          )}</For>
        </div>
        <Show when={stale()}>
          <button class={game.errorBorder} onClick={() => location.reload()}>Profile changed · Reload</button>
        </Show>
        <Show when={!stale() && unsaved()}><button class={game.errorBorder} onClick={flush}>Retry save</button></Show>
        <div class={styles.results} inert={!profile} aria-disabled={!profile}>
          <Show when={!profile}>
            <Summary stats={emptyStats(today())} period="Today" pending={false} />
          </Show>
          <Show when={displayedPeriod() === "Calendar"}>
            <Calendar date={date()} today={today()} activity={activity()} select={select} />
          </Show>
          <Show when={stats()}>{last => (
            <Summary stats={last().data} period={last().period}
              pending={last().period === "Calendar" && last().date !== date()} />
          )}</Show>
          <Show when={!stale() && failed()}>
            <button class={game.errorBorder} onClick={() => refresh(n => n + 1)}>Retry stats</button>
          </Show>
        </div>
      </ToolPanel>
    );
  }

  return { local: localPlay(), bookmark: profile?.bookmark, save: profile ? save : undefined, synced, unsaved, today, Panel };
}
