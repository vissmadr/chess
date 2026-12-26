import { createSignal, For, onCleanup, Show } from "solid-js";
import { defaults, groups, personalOpening, ratingLimits } from "../../puzzles.ts";
import type { Filters } from "../../puzzles.ts";
import type { createPuzzleSet } from "./puzzle-set";
import { shortcutTitle } from "../hotkeys";
import { useShortcut } from "../ToolPanel";
import { ErrorNotice } from "../ErrorNotice";
import styles from "./PuzzleFilters.module.css";
import game from "../GameView.module.css";

const labels: Record<string, string> = {
  attackingF2F7: "Attacking f2 or f7",
  xRayAttack: "X-ray attack",
  underPromotion: "Underpromotion",
  superGM: "Super GM",
  morphysMate: "Morphy’s mate",
  crushing: "Decisive advantage",
  pillsburysMate: "Pillsbury’s mate",
  swallowstailMate: "Swallow’s tail mate",
  queenRookEndgame: "Queen and rook endgame",
  master: "Master game",
  masterVsMaster: "Master vs master",
};

function tagLabel(tag: string) {
  return labels[tag] ?? tag.charAt(0).toUpperCase() + tag.slice(1).replace(/[A-Z0-9]/g, c => " " + c.toLowerCase());
}

type Rating = Pick<Filters, "min" | "max">;

export function RatingRange(props: { value: Rating; change: (value: Rating) => void }) {
  const percent = (rating: number) => 100 * (rating - ratingLimits.min) / (ratingLimits.max - ratingLimits.min) + "%";

  function changeRating(bound: "min" | "max", input: HTMLInputElement) {
    const value = input.valueAsNumber;
    input.valueAsNumber = bound === "min" ? Math.min(value, props.value.max) : Math.max(value, props.value.min);
    props.change({ min: props.value.min, max: props.value.max, [bound]: input.valueAsNumber });
  }

  return (
    <div class={game.slider}>
      Rating <strong>{props.value.min} – {props.value.max}</strong>
      <div class={styles.range} style={{ "--low": percent(props.value.min), "--high": percent(props.value.max) }}>
        <For each={["min", "max"] as const}>{bound => (
          <input type="range" step="25" min={ratingLimits.min} max={ratingLimits.max} value={props.value[bound]}
            aria-label={bound === "min" ? "Minimum rating" : "Maximum rating"}
            onInput={event => changeRating(bound, event.currentTarget)} />
        )}</For>
      </div>
    </div>
  );
}

export function PuzzleFilters(props: {
  reviews: boolean;
  filters: Filters;
  apply: ReturnType<typeof createPuzzleSet>["apply"];
  close: () => void;
  load: (() => void) | undefined;
}) {
  const shortcut = useShortcut();
  const [draft, setDraft] = createSignal(props.filters);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const controller = new AbortController();
  onCleanup(() => controller.abort());

  function change(filters: Filters) {
    setError("");
    setDraft(filters);
  }

  function toggle(tag: string) {
    const { tags } = draft();
    change({ ...draft(), tags: tags.includes(tag) ? tags.filter(t => t !== tag) : [...tags, tag] });
  }

  async function apply() {
    setLoading(true);
    setError("");
    try {
      const result = await props.apply(draft(), controller.signal);
      if (result === "applied") props.close();
      else if (result === "empty") setError("No matches");
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      setError("Could not load puzzles.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section class={styles.filters} aria-label="Puzzle filters">
      <div class={styles.body} inert={loading()}>
        <RatingRange value={draft()} change={value => change({ ...draft(), ...value })} />
        <label>
          <input type="checkbox" checked={draft().tags.includes(personalOpening)}
            onChange={() => toggle(personalOpening)} />
          Personal Opening
        </label>
        <Show when={props.reviews}>
          <label>
            <input type="checkbox" checked={draft().reviews}
              onChange={event => change({ ...draft(), reviews: event.currentTarget.checked })} />
            Mix in reviews
          </label>
        </Show>
        <For each={groups}>{group => (
          <details>
            <summary aria-description={group.tags.some(tag => draft().tags.includes(tag)) ? "Filters selected" : undefined}>
              {group.title}
            </summary>
            <div class={styles.tags}>
              <For each={group.tags}>{tag => (
                <button aria-pressed={draft().tags.includes(tag)} onClick={() => toggle(tag)}>
                  {tagLabel(tag)}
                </button>
              )}</For>
            </div>
          </details>
        )}</For>
      </div>
      <Show when={error()}><ErrorNotice message={error()} /></Show>
      <div class={game.choices}>
        <button disabled={loading()} onClick={() => change(defaults)}>Reset</button>
        <Show when={props.load} keyed fallback={<button onClick={props.close}>Cancel</button>}>
          {load => (
            <button aria-keyshortcuts={shortcut("Start / Advance")}
              title={shortcutTitle("Load current set", shortcut("Start / Advance"))} onClick={load}>Load</button>
          )}
        </Show>
        <button class={error() ? game.errorBorder : game.primary} disabled={loading()} onClick={apply}>
          {loading() ? "Loading…" : "Apply"}
        </button>
      </div>
    </section>
  );
}
