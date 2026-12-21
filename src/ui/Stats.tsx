import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy, periods } from "../progress.ts";
import type { Activity, Period, Result, Stats } from "../progress.ts";
import { fetchStats, localPlay, postResult } from "./local-progress";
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
            + `${row()?.coordinates ?? 0} coordinates`;
          return (
            <button aria-label={description()} title={description()} aria-pressed={props.date.getDate() === day}
              aria-current={current() && props.today.getDate() === day ? "date" : undefined}
              disabled={current() && day > props.today.getDate()}
              class={!showAccuracy() && (row()?.drills || row()?.coordinates) ? styles.other : undefined}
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
        <small class={styles.legend}><span>0</span><i />150+ puzzles <span>• Drills or coordinates</span></small>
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
  const drills = () => props.stats.drills;
  const complete = () => drills().reduce((sum, item) => sum + item.complete, 0);
  return (
    <div class={styles.summary} aria-busy={props.pending}>
      <strong>Puzzles <span>{puzzles().attempts}</span></strong>
      <div>New <span>{puzzles().attempts - puzzles().repeats}</span></div>
      <div>Repeated <span>{puzzles().repeats}</span></div>
      <div>Solves <span>{puzzles().solved}</span></div>
      <div>Misses <span>{puzzles().attempts - puzzles().solved}</span></div>
      <div>Accuracy <span>{accuracy(puzzles().solved, puzzles().attempts)}</span></div>
      <div>Average solve time <span>{puzzles().solved ? (puzzles().averageMs / 1000).toFixed(1) + " s" : "—"}</span></div>
      <Show when={props.stats.chart.length}>
        <TrainingChart bars={props.stats.chart} period={props.period} kind="puzzles" />
      </Show>
      <Show when={props.stats.topics.length}>
        <strong>Woodpecker</strong>
        <PuzzleScores rows={props.stats.topics} group="Topic" />
      </Show>
      <strong>Drills <span>{complete()}</span></strong>
      <For each={drills()}>{row => <div>{row.name} <span>{row.complete}</span></div>}</For>
      <Show when={props.stats.chart.length}>
        <TrainingChart bars={props.stats.chart} period={props.period} kind="drills" />
      </Show>
      <strong>Coordinates</strong>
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

export function createProgress() {
  const [open, setOpen] = createSignal(localPlay() && window.matchMedia("(min-width: 62rem)").matches);
  const [period, setPeriod] = createSignal<Period>("Today");
  const [today, setToday] = createSignal(new Date());
  const [selected, setSelected] = createSignal<Date>();
  const date = () => selected() ?? today();
  const [stats, setStats] = createSignal<{ date: Date; data: Stats }>();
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
  const pending: Result[] = [];
  let saving = false;

  createEffect(() => {
    if (!localPlay()) return;
    const now = today();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    const timer = window.setTimeout(() => setToday(new Date()), midnight.getTime() - Date.now());
    onCleanup(() => window.clearTimeout(timer));
  });

  createEffect(() => {
    if (!open() || period() !== "Today") return;
    const last = stats()?.data.chart.at(-1);
    if (!last || new Date(last.to * 1000).getHours() === 0) return;
    const delay = last.to * 1000 - Date.now();
    if (delay <= 0) return;
    const timer = window.setTimeout(() => refresh(n => n + 1), delay);
    onCleanup(() => window.clearTimeout(timer));
  });

  async function flush() {
    if (saving) return;
    saving = true;
    try {
      while (pending[0]) {
        await postResult(pending[0]);
        pending.shift();
      }
      setUnsaved(false);
      setSynced(true);
      refresh(n => n + 1);
    } catch (error) {
      console.error(error);
      setUnsaved(true);
    } finally {
      saving = false;
    }
  }

  function save(result: Result) {
    setSynced(false);
    pending.push(result);
    void flush();
  }

  createEffect(() => {
    if (!open()) return;
    revision();
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setFailed(false);
    const day = date();
    fetchStats(period(), day, signal).then(data => {
      if (!signal.aborted) setStats({ date: day, data });
    }).catch(error => {
      if (signal.aborted) return;
      console.error(error);
      setFailed(true);
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    onCleanup(() => controller.abort());
  });

  function Panel() {
    return (
      <ToolPanel title="Stats" enabled={open()} onToggle={() => setOpen(!open())}
        detail={<Show when={unsaved()} fallback={<PanelSpinner />}><small role="alert">Unsaved</small></Show>}>
        <div class={styles.periods} aria-busy={loading()}>
          <For each={periods}>{item => (
            <button aria-pressed={period() === item} onClick={() => {
              if (item !== period()) {
                setStats(undefined);
                setSelected(undefined);
              }
              setPeriod(item);
            }}>{item}</button>
          )}</For>
        </div>
        <Show when={unsaved()}><button class={game.errorBorder} onClick={flush}>Retry save</button></Show>
        <Show when={period() === "Calendar"}>
          <Calendar date={date()} today={today()} activity={activity()} select={select} />
        </Show>
        <Show when={failed()} fallback={
          <Show when={stats()}>{last => (
            <Summary stats={last().data} pending={last().date !== date()} period={period()} />
          )}</Show>
        }>
          <button class={game.errorBorder} onClick={() => refresh(n => n + 1)}>Retry stats</button>
        </Show>
      </ToolPanel>
    );
  }

  return { save: localPlay() ? save : undefined, synced, unsaved, today, Panel };
}
