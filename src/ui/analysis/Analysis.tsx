import { createEffect, createMemo, createSignal, For, mapArray, on, onCleanup, Show } from "solid-js";
import type { Analyze, Candidate } from "../../engines/types.ts";
import type { OpeningBook } from "../../openings/index.ts";
import type { Game } from "../../rules/index.ts";
import { reviewLine, reviewSuggestions } from "./game-analysis";
import { OutcomeBar } from "./OutcomeBar";
import { AnalysisGraph } from "./AnalysisGraph";
import { MoveList } from "../History";
import type { HistoryProps } from "../History";
import { ToolPanel, useTool } from "../ToolPanel";
import styles from "./Analysis.module.css";
import { ErrorNotice } from "../ErrorNotice";

export function Analysis(props: HistoryProps & {
  analyze: Analyze;
  milliseconds: number;
  book: OpeningBook | null | undefined;
}) {
  const open = useTool("Analysis");
  const [results, setResults] = createSignal(new WeakMap<Game, readonly Candidate[]>(), { equals: false });
  const [failed, setFailed] = createSignal<Game>();
  const count = () => props.line.length - 1;
  const loading = () => open() && props.book === undefined;
  const review = createMemo(() => {
    const line = open() && count() && !loading() ? props.line : [];
    return reviewLine(line, results(), props.book);
  });
  const selected = () => props.line[props.cursor];
  const alternatives = createMemo(() => {
    const game = selected();
    const position = review().positions[props.cursor];
    if (!game) return [];
    if (!count()) return reviewSuggestions(game, { quality: undefined }, results().get(game) ?? []);
    if (!position) return [];
    return reviewSuggestions(game, position, results().get(game.previous ?? game) ?? [], props.book);
  });
  const limit = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 1) - 1));
  // Book positions need an engine result only while displayed in the outcome bar.
  const pending = createMemo(() => {
    if (!open() || loading()) return [];
    if (review().pending.size) return Array.from(review().pending);
    const game = selected();
    return game && !game.result && !results().has(game) ? [game] : [];
  });
  const hasError = () => {
    const game = failed();
    return !!game && pending().includes(game);
  };
  const analyzing = () => (count() ? review().pending.size : pending().length) > 0 && !hasError();
  const searches = () => hasError() ? [] : pending().slice(0, limit);

  createEffect(on(() => props.milliseconds, () => setResults(new WeakMap()), { defer: true }));

  function search(game: Game) {
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    props.analyze(game, props.milliseconds, signal).then(candidates => {
      if (signal.aborted) return;
      if (!candidates.length) throw new Error("Analysis returned no moves.");
      setResults(current => current.set(game, candidates));
    }).catch(error => {
      if (signal.aborted) return;
      console.error("Game analysis failed.", error);
      setFailed(game);
    });
  }

  // Keep each search alive by snapshot as other workers finish or the line changes.
  createEffect(mapArray(searches, game => {
    createEffect(() => search(game));
  }));

  createEffect(() => {
    if (open()) return;
    setFailed(undefined);
  });

  return (
    <ToolPanel title="Analysis">
      <Show when={!loading() && !analyzing()} fallback={
        <div class={styles.loading} aria-busy="true">
          <label>
            Analyzing…
            <Show when={count()}><span>{review().completed} / {count()}</span></Show>
            <progress max={count() || 1} value={review().completed} />
          </label>
        </div>
      }>
        <Show when={(!hasError() || review().positions.length > 0) && selected()}>{game => (
          <div class={styles.review}>
            <Show when={count()}>
              <MoveList line={props.line} cursor={props.cursor} go={props.go} analysis={review().positions} />
            </Show>
            <div class={styles.alternatives} aria-label="Move suggestions" role="list">
              <For each={alternatives()}>{option => (
                <div role="listitem" data-quality={option.score === "Book" ? "Book" : undefined}>
                  <strong>{option.label}</strong>
                  <small>{option.score}</small>
                </div>
              )}</For>
            </div>
            <Show when={count() && review().positions.length}>
              <AnalysisGraph line={props.line} cursor={props.cursor} go={props.go} positions={review().positions} />
            </Show>
            <OutcomeBar game={game()} best={results().get(game())?.[0]} />
          </div>
        )}</Show>
      </Show>
      <Show when={hasError()}>
        <ErrorNotice message="Analysis unavailable." action={{ label: "Retry analysis", run: () => setFailed(undefined) }} />
      </Show>
    </ToolPanel>
  );
}
