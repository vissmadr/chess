import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy } from "../progress.ts";
import type { Period, TrainingBar } from "../progress.ts";
import styles from "./TrainingChart.module.css";

type ChartKind = "puzzles" | "drills";

function scale(peak: number) {
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const step = Math.max(1, magnitude * (peak <= 2 * magnitude ? .5 : peak <= 5 * magnitude ? 1 : 2));
  const count = Math.ceil(peak / step);
  return { max: count * step, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 2 });
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });
const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" });
const offset = new Intl.DateTimeFormat("en-GB", { timeZoneName: "shortOffset", hour: "2-digit", minute: "2-digit" });

function countLabel(value: number) {
  return value < 1000 ? String(value) : compact.format(value);
}

function hourLabel(start: Date, end: Date) {
  const hour = start.getHours();
  const repeated = new Date(start.getTime() - 3600000).getHours() === hour
    || new Date(start.getTime() + 3600000).getHours() === hour;
  return repeated ? offset.format(start) : time.format(start) + "–" + time.format(end);
}

function showHour(index: number, count: number) {
  const step = Math.ceil(count / 5);
  const last = count - 1;
  return index === last || (index % step === 0 && last - index >= step);
}

function describe(bar: TrainingBar, kind: ChartKind, period: Period) {
  const start = new Date(bar.from * 1000);
  const end = new Date((bar.to - 1) * 1000);
  const label = period === "Today" ? hourLabel(start, end) : date.formatRange(start, end);
  const day = period === "Today" ? time.format(start) : weekday.format(start);
  if (kind === "drills") {
    const result = bar.drills === 1 ? "1 drill completed" : bar.drills + " drills completed";
    return { label, day, total: bar.drills, result, description: label + ", " + result };
  }
  const misses = bar.attempts - bar.solved;
  const result = bar.solved === 1 ? "1 solve" : bar.solved + " solves";
  const missedLabel = misses === 1 ? "1 miss" : misses + " misses";
  const score = accuracy(bar.solved, bar.attempts);
  return {
    label, day, total: bar.attempts, result, solved: bar.solved, misses, missedLabel, score,
    percent: bar.attempts ? Math.round(bar.solved / bar.attempts * 100) + "%" : "—",
    description: `${label}, ${result}, ${missedLabel}, ${score} accuracy`,
  };
}

export function TrainingChart(props: { bars: TrainingBar[]; period: Period; kind: ChartKind }) {
  const bars = createMemo(() => props.bars.map(bar => describe(bar, props.kind, props.period)));
  const hourly = () => props.period === "Today";
  const emptyScale = () => props.kind === "drills" ? 5 : hourly() ? 10 : 150;
  const axis = createMemo(() => scale(Math.max(...bars().map(bar => bar.total)) || emptyScale()));
  const interval = () => hourly() ? "Hourly" : props.period === "7 days" ? "Daily" : "All-time";
  const title = () => interval() + (props.kind === "drills" ? " drill completions" : " puzzle results");
  const [preview, setPreview] = createSignal<ReturnType<typeof describe>>();
  const [pinned, setPinned] = createSignal<ReturnType<typeof describe>>();

  function dismiss(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    setPreview(undefined);
    setPinned(undefined);
  }

  document.addEventListener("keydown", dismiss);
  onCleanup(() => document.removeEventListener("keydown", dismiss));

  return (
    <section class={styles.chart} data-kind={props.kind} data-hourly={hourly()} role="group" aria-label={title()}>
      <div class={styles.plot}>
        <For each={axis().ticks}>{tick => (
          <span class={styles.tick} aria-hidden="true" style={{ bottom: tick / axis().max * 100 + "%" }}>
            <span>{countLabel(tick)}</span>
          </span>
        )}</For>
        <For each={bars()}>{(bar, index) => {
          const visible = () => (preview() ?? pinned()) === bar;
          function toggle(button: HTMLButtonElement) {
            button.focus({ preventScroll: true });
            setPreview(undefined);
            setPinned(pinned() === bar ? undefined : bar);
          }

          return (
            <button aria-expanded={visible()} onClick={event => toggle(event.currentTarget)}
              onPointerEnter={event => { if (event.pointerType !== "touch") setPreview(bar); }}
              onPointerLeave={() => setPreview(undefined)}
              onFocus={() => setPreview(bar)}
              onBlur={() => {
                if (preview() === bar) setPreview(undefined);
                if (pinned() === bar) setPinned(undefined);
              }}
              aria-label={bar.description}>
              <Show when={bar.total}>
                <span class={styles.bar} style={{ height: bar.total / axis().max * 100 + "%" }}>
                  <Show when={bars().length <= 10}><span>{countLabel(bar.total)}</span></Show>
                  <Show when={bar.solved}><i style={{ flex: bar.solved, background: "var(--solves)" }} /></Show>
                  <Show when={bar.misses}><i style={{ flex: bar.misses, background: "var(--misses)" }} /></Show>
                </span>
              </Show>
              <Show when={props.period === "7 days" || (hourly() && showHour(index(), bars().length))}>
                <span class={styles.label}>
                  {bar.day}
                  <Show when={!hourly() && bar.percent}><span>{bar.percent}</span></Show>
                </span>
              </Show>
              <Show when={visible()}>
                <span class={styles.popup} data-left={index() >= Math.floor(bars().length / 2)} aria-hidden="true">
                  <strong>{bar.label}</strong>
                  <span>{bar.result}</span>
                  <Show when={bar.score}>
                    <span>{bar.missedLabel}</span>
                    <strong>{bar.score} accuracy</strong>
                  </Show>
                </span>
              </Show>
            </button>
          );
        }}</For>
      </div>
      <Show when={props.period === "All time"}>
        <div class={styles.range}>
          <Show when={props.bars[0]}>{first => <span>{date.format(first().from * 1000)}</span>}</Show>
          <Show when={props.bars.length > 1 && props.bars.at(-1)}>
            {last => <span>{date.format((last().to - 1) * 1000)}</span>}
          </Show>
        </div>
      </Show>
    </section>
  );
}
