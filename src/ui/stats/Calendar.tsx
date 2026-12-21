import { createMemo, For, Show } from "solid-js";
import type { Activity } from "../../progress.ts";
import { createStatsPopup } from "./stats-popup";
import popupStyles from "./StatsPopup.module.css";
import styles from "./Calendar.module.css";

const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });

export function sameMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

export function Calendar(props: { date: Date; today: Date; activity: Activity[]; select: (date: Date) => void }) {
  const year = () => props.date.getFullYear();
  const month = () => props.date.getMonth();
  const current = () => sameMonth(props.date, props.today);
  const length = () => new Date(year(), month() + 1, 0).getDate();
  const days = createMemo(() => Array.from({ length: length() }, (_, i) => new Date(year(), month(), i + 1)));
  const popup = createStatsPopup<Date>();
  const offset = () => (new Date(year(), month(), 1).getDay() + 6) % 7;
  const title = createMemo(() => props.date.toLocaleDateString("en", { month: "long", year: "numeric" }));

  return (
    <section class={styles.calendar} aria-label="Training calendar">
      <div class={styles.navigation}>
        <button aria-label="Previous month" onClick={() => props.select(new Date(year(), month() - 1, 1))}>‹</button>
        <strong>{title()}</strong>
        <button aria-label="Next month" disabled={current()}
          onClick={() => props.select(new Date(year(), month() + 1, 1))}>›</button>
      </div>
      <div class={styles.days}>
        <For each={["M", "T", "W", "T", "F", "S", "S"]}>{label => <small>{label}</small>}</For>
        <For each={days()}>{item => {
          const day = item.getDate();
          const label = date.format(item);
          const column = (item.getDay() + 6) % 7;
          const { visible, handlers } = popup(item);
          const volume = createMemo(() => props.activity.find(row => row.day === day)?.puzzles ?? 0);
          const intensity = () => volume() ? 15 + Math.min(1, volume() / 150) * 85 + "%" : "0%";
          const count = () => `${volume()} ${volume() === 1 ? "puzzle" : "puzzles"}`;
          return (
            <button {...handlers} aria-expanded={visible()} aria-label={label + ", " + count()}
              aria-current={current() && props.today.getDate() === day ? "date" : undefined}
              disabled={current() && day > props.today.getDate()}
              style={{ "grid-column": day === 1 ? offset() + 1 : undefined, "--intensity": intensity() }}>
              {day}
              <Show when={visible()}>
                <span class={popupStyles.popup} data-left={column >= 3} aria-hidden="true">
                  <strong>{label}</strong>
                  <span>{count()}</span>
                </span>
              </Show>
            </button>
          );
        }}</For>
      </div>
      <small class={styles.legend}><span>0</span><i />150+ puzzles</small>
    </section>
  );
}
