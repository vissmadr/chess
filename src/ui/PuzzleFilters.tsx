import { createSignal, For, onCleanup, Show } from "solid-js";
import { defaults, groups, personalOpening, ratingLimits } from "../puzzles.ts";
import type { Filters, PuzzlePage } from "../puzzles.ts";
import { localPlay } from "./local-progress";
import { fetchPuzzles } from "./puzzle";
import styles from "./PuzzleFilters.module.css";
import game from "./GameView.module.css";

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

export function PuzzleFilters(props: {
  filters: Filters;
  apply: (filters: Filters, page: PuzzlePage) => void;
  cancel: () => void;
}) {
  const [draft, setDraft] = createSignal(props.filters);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  const percent = (rating: number) => 100 * (rating - ratingLimits.min) / (ratingLimits.max - ratingLimits.min) + "%";

  function change(filters: Filters) {
    setError("");
    setDraft(filters);
  }

  function toggle(tag: string) {
    const { tags } = draft();
    change({ ...draft(), tags: tags.includes(tag) ? tags.filter(t => t !== tag) : [...tags, tag] });
  }

  function changeRating(bound: "min" | "max", input: HTMLInputElement) {
    const value = input.valueAsNumber;
    input.valueAsNumber = bound === "min" ? Math.min(value, draft().max) : Math.max(value, draft().min);
    change({ ...draft(), [bound]: input.valueAsNumber });
  }

  async function apply() {
    setLoading(true);
    setError("");
    try {
      const page = await fetchPuzzles(draft(), null, controller.signal);
      if (controller.signal.aborted) return;
      if (page.puzzles.length) props.apply(draft(), page);
      else setError("No matches");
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
        <strong>Rating <span>{draft().min} – {draft().max}</span></strong>
        <div class={styles.range} style={{ "--low": percent(draft().min), "--high": percent(draft().max) }}>
          <For each={["min", "max"] as const}>{bound => (
            <input type="range" step="25" min={ratingLimits.min} max={ratingLimits.max} value={draft()[bound]}
              aria-label={bound === "min" ? "Minimum rating" : "Maximum rating"}
              onInput={event => changeRating(bound, event.currentTarget)} />
          )}</For>
        </div>
        <label>
          <input type="checkbox" checked={draft().popular}
            onChange={event => change({ ...draft(), popular: event.currentTarget.checked })} />
          Popularity ≥ 95 · 1,000+ plays
        </label>
        <label>
          <input type="checkbox" checked={draft().tags.includes(personalOpening)}
            onChange={() => toggle(personalOpening)} />
          Personal Opening
        </label>
        <Show when={localPlay()}>
          <label>
            <input type="checkbox" checked={draft().reviews}
              onChange={event => change({ ...draft(), reviews: event.currentTarget.checked })} />
            Mix in reviews
          </label>
        </Show>
        <For each={groups}>{group => (
          <details>
            <summary>
              {group.title}
              <span>{group.tags.filter(tag => draft().tags.includes(tag)).map(tagLabel).join(", ")}</span>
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
      <span class={game.spoken} role="alert">{error()}</span>
      <div class={game.row}>
        <button disabled={loading()} onClick={() => change(defaults)}>Reset</button>
        <button onClick={props.cancel}>Cancel</button>
        <button class={error() ? game.errorBorder : game.primary} disabled={loading()} onClick={apply}>
          {loading() ? "Loading…" : "Apply"}
        </button>
      </div>
    </section>
  );
}
