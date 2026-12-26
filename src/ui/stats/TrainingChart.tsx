import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy } from "../../progress.ts";
import type { Period, TrainingBar } from "../../progress.ts";
import styles from "./TrainingChart.module.css";

const chartTitles = {
  puzzles: "puzzle results",
  drills: "endgame completions",
  repertoire: "repertoire lines",
  coordinates: "coordinate results",
};
type ChartKind = keyof typeof chartTitles;

function scale(peak: number) {
  const target = Math.max(1, peak / 3);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const step = Math.ceil(target / magnitude) * magnitude;
  return { max: 3 * step, ticks: [0, step, 2 * step, 3 * step] };
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 2 });
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });

const hour = new Intl.DateTimeFormat("en", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric" });

function describe(bar: TrainingBar, kind: ChartKind, period: Period, index: number) {
  const start = new Date(bar.from * 1000);
  const end = new Date((bar.to - 1) * 1000);
  const label = period === "Today"
    ? shortDate.format(start) + "\n" + hour.format(start) + "–" + hour.format(end)
    : date.formatRange(start, end);
  let tick = "";
  if (period === "7 days") tick = weekday.format(start);
  if (period === "Today" && index % 4 === 2) tick = hour.format(start);
  if (kind === "drills" || kind === "repertoire") {
    const total = bar[kind];
    const unit = kind === "drills" ? "endgame" : "line";
    const result = total + " " + unit + (total === 1 ? "" : "s") + " completed";
    return { label, tick, total, result, description: label + ", " + result };
  }
  const correct = kind === "coordinates" ? bar.correct : bar.solved;
  const misses = kind === "coordinates" ? bar.missed : bar.attempts - bar.solved;
  const total = correct + misses;
  const result = kind === "coordinates" ? correct + " correct" : correct === 1 ? "1 solve" : correct + " solves";
  const missedLabel = misses === 1 ? "1 miss" : misses + " misses";
  const score = total ? accuracy(correct, total) + " accuracy" : undefined;
  return {
    label, tick, total, result, correct, misses, missedLabel, score,
    description: [label, result, missedLabel, score].filter(Boolean).join(", "),
  };
}

export function TrainingChart(props: { bars: TrainingBar[]; period: Period; kind: ChartKind }) {
  const bars = createMemo(() => props.bars.map((bar, index) => describe(bar, props.kind, props.period, index)));
  const allTime = () => props.period === "All time";
  const emptyScale = () => props.kind === "puzzles" ? 150 : 5;
  const axis = createMemo(() => scale(Math.max(...bars().map(bar => bar.total)) || emptyScale()));
  const interval = () => allTime() ? "All-time" : props.period === "Today" ? "Hourly" : "Daily";
  const title = () => interval() + " " + chartTitles[props.kind];

  type Bar = ReturnType<typeof describe>;
  const [preview, setPreview] = createSignal<Bar>();
  const [pinned, setPinned] = createSignal<Bar>();

  function dismiss(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    setPreview(undefined);
    setPinned(undefined);
  }

  document.addEventListener("keydown", dismiss);
  onCleanup(() => document.removeEventListener("keydown", dismiss));

  return (
    <section class={styles.chart} data-kind={props.kind} data-hourly={props.period === "Today"} role="group" aria-label={title()}>
      <For each={axis().ticks}>{tick => (
        <span class={styles.tick} aria-hidden="true" style={{ bottom: tick / axis().max * 100 + "%" }}>
          {tick < 1000 ? tick : compact.format(tick)}
        </span>
      )}</For>
      <div class={styles.plot}>
        <For each={bars()}>{(bar, index) => {
          const visible = () => (preview() ?? pinned()) === bar;
          function leave() {
            if (preview() === bar) setPreview(undefined);
          }
          return (
            <button aria-expanded={visible()} aria-label={bar.description}
              onClick={event => {
                event.currentTarget.focus({ preventScroll: true });
                setPreview(undefined);
                setPinned(previous => previous === bar ? undefined : bar);
              }}
              onPointerEnter={event => {
                if (event.pointerType !== "touch") setPreview(bar);
              }}
              onPointerLeave={leave}
              onFocus={() => setPreview(bar)}
              onBlur={() => {
                leave();
                if (pinned() === bar) setPinned(undefined);
              }}>
              <Show when={bar.total}>
                <span class={styles.bar} style={{ height: bar.total / axis().max * 100 + "%" }}>
                  <Show when={bar.correct}><i style={{ flex: bar.correct, background: "var(--correct)" }} /></Show>
                  <Show when={bar.misses}><i style={{ flex: bar.misses, background: "var(--misses)" }} /></Show>
                </span>
              </Show>
              <Show when={bar.tick}>
                <span class={styles.label}>{bar.tick}</span>
              </Show>
              <Show when={visible()}>
                <span class={styles.popup} data-left={index() >= Math.floor(bars().length / 2)} aria-hidden="true">
                  <strong>{bar.label}</strong>
                  <span>{bar.result}</span>
                  <Show when={bar.missedLabel}><span>{bar.missedLabel}</span></Show>
                  <Show when={bar.score}><strong>{bar.score}</strong></Show>
                </span>
              </Show>
            </button>
          );
        }}</For>
      </div>
      <Show when={allTime()}>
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
