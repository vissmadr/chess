import { createEffect, createSignal, For, onCleanup, Show } from "solid-js";
import { periods } from "../progress.ts";
import type { Period, Result, Stats } from "../progress.ts";
import { fetchStats, localPlay, postResult } from "./local-progress";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import game from "./GameView.module.css";
import styles from "./Stats.module.css";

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
  const [stats, setStats] = createSignal<Stats>();
  const [revision, refresh] = createSignal(0);
  const [loading, setLoading] = createSignal(false);
  const [failed, setFailed] = createSignal(false);
  const [unsaved, setUnsaved] = createSignal(false);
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
      refresh(n => n + 1);
    } catch (error) {
      console.error(error);
      setUnsaved(true);
    } finally {
      saving = false;
    }
  }

  function save(result: Result) {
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
    fetchStats(period(), signal).then(data => {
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
        <div class={game.choices} aria-busy={loading()}>
          <For each={periods}>{item => (
            <button aria-pressed={period() === item} onClick={() => {
              if (item !== period()) setStats(undefined);
              setPeriod(item);
            }}>{item}</button>
          )}</For>
        </div>
        <Show when={unsaved()}><button class={game.errorBorder} onClick={flush}>Retry save</button></Show>
        <Show when={failed()} fallback={<Show when={stats()}>{data => <Summary stats={data()} />}</Show>}>
          <button class={game.errorBorder} onClick={() => refresh(n => n + 1)}>Retry stats</button>
        </Show>
      </ToolPanel>
    );
  }

  return { save: localPlay() ? save : undefined, Panel };
}
