import { createMemo, createSignal, For, Show } from "solid-js";
import { accuracy } from "../../progress.ts";
import type { Activity } from "../../progress.ts";
import game from "../GameView.module.css";
import styles from "./Calendar.module.css";

export function sameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function Calendar(props: { date: Date; today: Date; activity: Activity[] | undefined; select: (date: Date) => void }) {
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
