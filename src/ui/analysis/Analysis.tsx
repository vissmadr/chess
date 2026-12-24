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
  const active = () => open() && count() > 0 && props.book !== undefined;
  const review = createMemo(() => {
    const line = active() ? props.line : [];
    return reviewLine(line, results(), props.book);
  });
  const selected = () => props.line[props.cursor];
  const best = () => {
    const game = selected();
    return game && results().get(game)?.[0];
  };
  const alternatives = createMemo(() => {
    const game = selected();
    const position = review().positions[props.cursor];
    if (!game || !position || (props.cursor > 0 && !position.quality)) return;
    return reviewSuggestions(game, position, results().get(game.previous ?? game) ?? [], props.book);
  });
  const limit = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 1) - 1));
  // Book positions need an engine result only while displayed in the outcome bar.
  const pending = createMemo(() => {
    if (!active()) return [];
    const queue = Array.from(review().pending);
    const game = selected();
    if (game && !game.result && !results().has(game) && !review().pending.has(game)) queue.push(game);
    return queue;
  });
  const hasError = () => {
    const game = failed();
    return !!game && pending().includes(game);
  };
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
      <div class={styles.review}>
        <MoveList line={props.line} cursor={props.cursor} go={props.go} analysis={review().positions} />
        <div class={styles.alternatives} aria-label="Move suggestions" role="list">
          <Show when={!alternatives()}>
            <div aria-hidden="true" />
            <div aria-hidden="true" />
            <div aria-hidden="true" />
          </Show>
          <For each={alternatives()}>{option => (
            <div role="listitem" data-quality={option.quality}>
              <strong>{option.label}</strong>
              <small>{option.score}</small>
            </div>
          )}</For>
        </div>
        <Show when={count()} fallback={<div class={styles.graph} />}>
          <AnalysisGraph line={props.line} cursor={props.cursor} go={props.go}
            positions={review().positions} lastBook={review().lastBook} />
        </Show>
        <OutcomeBar game={count() ? selected() : undefined} best={best()} />
      </div>
      <Show when={hasError()}>
        <ErrorNotice message="Analysis unavailable." action={{ label: "Retry analysis", run: () => setFailed(undefined) }} />
      </Show>
    </ToolPanel>
  );
}
