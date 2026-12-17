import { createSignal, For, onCleanup, Show } from "solid-js";
import { defaults, groups, tagLabel } from "../puzzles.ts";
import type { Filters, PuzzlePage } from "../puzzles.ts";
import { fetchPuzzles } from "./puzzle";
import styles from "./PuzzleFilters.module.css";
import game from "./GameView.module.css";

export function PuzzleFilters(props: {
  filters: Filters;
  apply: (filters: Filters, page: PuzzlePage) => void;
  cancel: (() => void) | null;
}) {
  const [draft, setDraft] = createSignal(props.filters);
  const [loading, setLoading] = createSignal(false);
  const [error, setError] = createSignal("");
  const controller = new AbortController();
  onCleanup(() => controller.abort());
  const percent = (rating: number) => 100 * (rating - defaults.min) / (defaults.max - defaults.min) + "%";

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
      else setError("No matches. Widen the rating range or remove a filter.");
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error(error);
      setError("Could not load puzzles. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section class={styles.filters} aria-label="Puzzle filters">
      <header>
        <h2>Puzzle filters</h2>
        <button disabled={loading()} onClick={() => change(defaults)}>Reset</button>
      </header>
      <div class={styles.body} inert={loading()}>
        <strong>Rating <span>{draft().min} – {draft().max}</span></strong>
        <div class={styles.range} style={{ "--low": percent(draft().min), "--high": percent(draft().max) }}>
          <For each={["min", "max"] as const}>{bound => (
            <input type="range" step="25" min={defaults.min} max={defaults.max} value={draft()[bound]}
              aria-label={bound === "min" ? "Minimum rating" : "Maximum rating"}
              onInput={event => changeRating(bound, event.currentTarget)} />
          )}</For>
        </div>
        <label>
          <input type="checkbox" checked={draft().popular}
            onChange={event => change({ ...draft(), popular: event.currentTarget.checked })} />
          Popularity ≥ 95 and at least 1,000 plays
        </label>
        <p>Choose any tags within a group. Puzzles must match each group you use.</p>
        <For each={groups}>{group => (
          <section aria-label={group.title}>
            <strong>{group.title}</strong>
            <div class={styles.tags}>
              <For each={group.tags}>{tag => (
                <button aria-pressed={draft().tags.includes(tag)} onClick={() => toggle(tag)}>
                  {tagLabel(tag)}
                </button>
              )}</For>
            </div>
          </section>
        )}</For>
      </div>
      <Show when={error()}><div role="alert">{error()}</div></Show>
      <footer>
        <Show when={props.cancel}>{cancel => <button onClick={cancel()}>Cancel</button>}</Show>
        <button class={game.primary} disabled={loading()} onClick={apply}>
          {loading() ? "Finding puzzles…" : "Apply filters"}
        </button>
      </footer>
    </section>
  );
}
