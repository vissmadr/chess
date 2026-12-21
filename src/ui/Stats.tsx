import { createEffect, createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { periods } from "../progress.ts";
import type { Activity, Period, Result, Stats } from "../progress.ts";
import { fetchStats, localPlay, postResult } from "./local-progress";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import game from "./GameView.module.css";
import styles from "./Stats.module.css";

function Calendar(props: { date: Date; activity: Activity[]; select: (date: Date) => void }) {
  const today = new Date();
  const year = () => props.date.getFullYear();
  const month = () => props.date.getMonth();
  const current = () => year() === today.getFullYear() && month() === today.getMonth();
  const length = () => new Date(year(), month() + 1, 0).getDate();
  const offset = () => (new Date(year(), month(), 1).getDay() + 6) % 7;
  const total = () => props.activity.reduce((sum, item) => sum + item.puzzles, 0);
  const monthName = createMemo(() => props.date.toLocaleDateString("en", { month: "long" }));
  const title = () => monthName() + " " + year();

  return (
    <section class={styles.calendar} aria-label="Training calendar">
      <div class={styles.month}>
        <button aria-label="Previous month" onClick={() => props.select(new Date(year(), month(), 0))}>‹</button>
        <strong>{title()}</strong>
        <button aria-label="Next month" disabled={current()}
          onClick={() => props.select(new Date(year(), month() + 1, 1))}>›</button>
      </div>
      <div class={styles.days}>
        <For each={["M", "T", "W", "T", "F", "S", "S"]}>{label => <small>{label}</small>}</For>
        <For each={Array.from({ length: length() }, (_, i) => i + 1)}>{day => {
          const row = createMemo(() => props.activity.find(item => item.day === day));
          const volume = () => row()?.puzzles ?? 0;
          const intensity = () => Math.min(1, volume() / 150);
          const description = () => `${day} ${title()}, ${volume()} puzzles, ${row()?.drills ?? 0} drills, `
            + `${row()?.coordinates ?? 0} coordinates`;
          return (
            <button aria-label={description()} title={description()} aria-pressed={props.date.getDate() === day}
              aria-current={current() && today.getDate() === day ? "date" : undefined}
              disabled={current() && day > today.getDate()}
              class={row()?.drills || row()?.coordinates ? styles.other : undefined}
              style={{ "grid-column": day === 1 ? offset() + 1 : undefined, "--volume": volume() ? 15 + intensity() * 85 + "%" : "0%" }}
              onClick={() => props.select(new Date(year(), month(), day))}>
              {day}
            </button>
          );
        }}</For>
      </div>
      <small class={styles.legend}><span>0</span><i />150+ puzzles <span>• Drills or coordinates</span></small>
      <small>
        {props.activity.length} active {props.activity.length === 1 ? "day" : "days"} ·{" "}
        {total()} {total() === 1 ? "puzzle" : "puzzles"} in {monthName()}
      </small>
      <strong>{props.date.toLocaleDateString("en", { weekday: "long", month: "long", day: "numeric" })}</strong>
    </section>
  );
}

function Summary(props: { stats: Stats }) {
  const puzzles = () => props.stats.puzzles;
  const drills = () => props.stats.drills;
  const complete = () => drills().reduce((sum, item) => sum + item.complete, 0);
  const attempts = () => drills().reduce((sum, item) => sum + item.attempts, 0);
  return (
    <div class={styles.summary}>
      <strong>Puzzles <span>{puzzles().attempts}</span></strong>
      <div>New / repeated <span>{puzzles().attempts - puzzles().repeats} / {puzzles().repeats}</span></div>
      <div>Clean solves <span>{puzzles().clean}</span></div>
      <div>Assisted solves <span>{puzzles().assisted}</span></div>
      <div>Unsolved <span>{puzzles().attempts - puzzles().clean - puzzles().assisted}</span></div>
      <div>Average clean solve <span>{puzzles().clean ? (puzzles().averageMs / 1000).toFixed(1) + " s" : "—"}</span></div>
      <Show when={props.stats.topics.length}>
        <strong>Woodpecker</strong>
        <table aria-label="Woodpecker results by topic">
          <thead><tr><th>Topic</th><th>Tried</th><th>Clean</th><th>Avg. clean</th></tr></thead>
          <tbody>
            <For each={props.stats.topics}>{row => (
              <tr>
                <th>{row.topic}</th><td>{row.attempts}</td><td>{Math.round(row.clean * 100 / row.attempts)}%</td>
                <td>{row.clean ? (row.averageMs / 1000).toFixed(1) + " s" : "—"}</td>
              </tr>
            )}</For>
          </tbody>
        </table>
      </Show>
      <strong>Drills completed <span>{complete()} / {attempts()}</span></strong>
      <For each={drills()}>{row => <div>{row.name} <span>{row.complete} / {row.attempts}</span></div>}</For>
      <strong>Coordinates</strong>
      <table>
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
      <small>All 64 squares · Best pace from runs of 30s or more</small>
    </div>
  );
}

export function createProgress() {
  const [open, setOpen] = createSignal(false);
  const [period, setPeriod] = createSignal<Period>("Today");
  const [date, setDate] = createSignal(new Date());
  const [stats, setStats] = createSignal<Stats>();
  const [revision, refresh] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [unsaved, setUnsaved] = createSignal(false);
  const [synced, setSynced] = createSignal(true);
  const pending: Result[] = [];
  let saving = false;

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
    fetchStats(period(), date(), signal).then(data => {
      if (!signal.aborted) setStats(data);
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
    if (!localPlay()) return null;
    return (
      <ToolPanel title="Stats" enabled={open()} onToggle={() => setOpen(!open())}
        detail={<Show when={unsaved()} fallback={<PanelSpinner />}><small role="alert">Unsaved</small></Show>}>
        <div class={styles.periods} aria-busy={loading()}>
          <For each={periods}>{item => (
            <button aria-pressed={period() === item} onClick={() => {
              if (item !== period()) {
                setStats(undefined);
                if (item === "Calendar") setDate(new Date());
              }
              setPeriod(item);
            }}>{item}</button>
          )}</For>
        </div>
        <Show when={unsaved()}><button class={game.errorBorder} onClick={flush}>Retry save</button></Show>
        <Show when={period() === "Calendar"}>
          <Calendar date={date()} activity={stats()?.activity ?? []} select={next => {
            if (next.getMonth() !== date().getMonth()) setStats(undefined);
            setDate(next);
          }} />
        </Show>
        <Show when={failed()} fallback={<Show when={stats()}>{data => <Summary stats={data()} />}</Show>}>
          <button class={game.errorBorder} onClick={() => refresh(n => n + 1)}>Retry stats</button>
        </Show>
      </ToolPanel>
    );
  }

  return { save: localPlay() ? save : undefined, synced, unsaved, Panel };
}
