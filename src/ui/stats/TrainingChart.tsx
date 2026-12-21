import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { accuracy } from "../../progress.ts";
import type { Period, TrainingBar } from "../../progress.ts";
import styles from "./TrainingChart.module.css";

type ChartKind = "puzzles" | "drills" | "repertoire";

const chartTitles = { puzzles: "puzzle results", drills: "drill completions", repertoire: "repertoire lines" };

function scale(peak: number) {
  // Four intervals keep the labels legible on the shorter graphs.
  const target = Math.max(1, peak / 4);
  const magnitude = 10 ** Math.floor(Math.log10(target));
  const factor = [1, 2, 5].find(value => value * magnitude >= target) ?? 10;
  const step = factor * magnitude;
  const count = Math.ceil(peak / step);
  return { max: count * step, ticks: Array.from({ length: count + 1 }, (_, i) => i * step) };
}

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumSignificantDigits: 2 });
const date = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });
const weekday = new Intl.DateTimeFormat("en", { weekday: "short" });

function describe(bar: TrainingBar, kind: ChartKind) {
  const start = new Date(bar.from * 1000);
  const end = new Date((bar.to - 1) * 1000);
  const label = date.formatRange(start, end);
  const day = weekday.format(start);
  if (kind !== "puzzles") {
    const total = bar[kind];
    const unit = kind === "drills" ? "drill" : "line";
    const result = total + " " + unit + (total === 1 ? "" : "s") + " completed";
    return { label, day, total, result, description: label + ", " + result };
  }
  const misses = bar.attempts - bar.solved;
  const result = bar.solved === 1 ? "1 solve" : bar.solved + " solves";
  const missedLabel = misses === 1 ? "1 miss" : misses + " misses";
  const score = accuracy(bar.solved, bar.attempts);
  return {
    label, day, total: bar.attempts, result, solved: bar.solved, misses, missedLabel, score,
    description: `${label}, ${result}, ${missedLabel}, ${score} accuracy`,
  };
}

export function TrainingChart(props: { bars: TrainingBar[]; period: Period; kind: ChartKind }) {
  const bars = createMemo(() => props.bars.map(bar => describe(bar, props.kind)));
  const allTime = () => props.period === "All time";
  const emptyScale = () => props.kind === "puzzles" ? 150 : 5;
  const axis = createMemo(() => scale(Math.max(...bars().map(bar => bar.total)) || emptyScale()));
  const interval = () => allTime() ? "All-time" : "Daily";
  const title = () => interval() + " " + chartTitles[props.kind];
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
    <section class={styles.chart} data-kind={props.kind} role="group" aria-label={title()}>
      <For each={axis().ticks}>{tick => (
        <span class={styles.tick} aria-hidden="true" style={{ bottom: tick / axis().max * 100 + "%" }}>
          {tick < 1000 ? tick : compact.format(tick)}
        </span>
      )}</For>
      <div class={styles.plot}>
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
                  <Show when={bar.solved}><i style={{ flex: bar.solved, background: "var(--solves)" }} /></Show>
                  <Show when={bar.misses}><i style={{ flex: bar.misses, background: "var(--misses)" }} /></Show>
                </span>
              </Show>
              <Show when={!allTime()}>
                <span class={styles.label}>{bar.day}</span>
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
