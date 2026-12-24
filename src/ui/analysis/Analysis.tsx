import { createEffect, createMemo, createSignal, For, mapArray, on, onCleanup, Show } from "solid-js";
import type { Analyze, Candidate } from "../../engines/types.ts";
import type { OpeningBook } from "../../openings/index.ts";
import type { Game } from "../../rules/index.ts";
import { moveMark, reviewLine, reviewCards } from "./game-analysis";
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
  const inBook = (index: number) => review().lastBook > 0 && index <= review().lastBook;
  const best = () => {
    const game = selected();
    return game && results().get(game)?.[0];
  };
  const cards = createMemo(() => {
    const game = selected();
    const position = review().positions[props.cursor];
    if (!game || !position) return;
    // A puzzle or workout can start after a setup move outside this line.
    const before = props.line[props.cursor - 1] ?? game;
    const move = props.cursor ? game.lastMove : null;
    const candidates = inBook(props.cursor - 1) ? [] : results().get(before) ?? [];
    const book = inBook(props.cursor) ? props.book ?? undefined : undefined;
    return reviewCards(before, move, position, candidates, book);
  });
  const limit = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 1) - 1));
  const pending = createMemo(() => Array.from(review().pending));
  const hasError = () => {
    const game = failed();
    return !!game && pending().includes(game);
  };
  const searches = createMemo(() => hasError() ? [] : pending().slice(0, limit));

  createEffect(on([() => props.analyze, () => props.milliseconds], () => setResults(new WeakMap()), { defer: true }));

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
        <MoveList line={props.line} cursor={props.cursor} go={props.go}
          analysis={review().positions} searches={searches()} />
        <div class={styles.alternatives} aria-label="Move suggestions" role="list">
          <Show when={!cards()?.length}>
            <div aria-hidden="true" />
            <div aria-hidden="true" />
            <div aria-hidden="true" />
          </Show>
          <For each={cards()}>{(option, index) => (
            <div role="listitem" data-quality={option.quality} aria-current={props.cursor > 0 && index() === 0 ? "true" : undefined}>
              <strong>{option.label}<span aria-hidden="true">{moveMark(option.quality)}</span></strong>
              <small>{option.quality ?? "…"}</small>
            </div>
          )}</For>
        </div>
        <Show when={count()} fallback={<div class={styles.graph} />}>
          <AnalysisGraph line={props.line} cursor={props.cursor} go={props.go}
            positions={review().positions} lastBook={review().lastBook} />
        </Show>
        <OutcomeBar game={count() ? selected() : undefined} best={best()} inBook={inBook(props.cursor)} />
      </div>
      <Show when={hasError()}>
        <ErrorNotice message="Analysis unavailable." action={{ label: "Retry analysis", run: () => setFailed(undefined) }} />
      </Show>
    </ToolPanel>
  );
}
