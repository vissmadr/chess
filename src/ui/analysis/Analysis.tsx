import { batch, createEffect, createMemo, createSignal, onCleanup, Show } from "solid-js";
import type { Analyze, Candidate } from "../../engines/types.ts";
import { openingName } from "../../openings/index.ts";
import type { OpeningBook } from "../../openings/index.ts";
import type { Game } from "../../rules/index.ts";
import { reviewLine } from "./game-analysis";
import { AnalysisGraph } from "./AnalysisGraph";
import { MoveList } from "../History";
import type { HistoryProps } from "../History";
import { defaultSearchMs, SearchTime } from "./SearchTime";
import { PanelSpinner, ToolPanel } from "../ToolPanel";
import styles from "./Analysis.module.css";
import { ErrorNotice } from "../ErrorNotice";

export function Analysis(props: HistoryProps & {
  analyze: Analyze;
  canNavigate: boolean;
  onOpen: () => void;
  book: OpeningBook | null | undefined;
}) {
  const [open, setOpen] = createSignal(false);
  const [milliseconds, setMilliseconds] = createSignal(defaultSearchMs);
  const [results, setResults] = createSignal(new WeakMap<Game, Candidate>(), { equals: false });
  const [failed, setFailed] = createSignal<Game>();
  const count = () => props.line.length - 1;
  const loading = () => open() && props.book === undefined;
  const review = createMemo(() => {
    const line = open() && count() && !loading() ? props.line : [];
    return reviewLine(line, results(), props.book);
  });
  const opening = createMemo(() => {
    const current = props.line[props.cursor];
    if (open() && current && props.book) return openingName(props.book, current);
  });
  // Appending moves keeps the same search alive while its snapshot is still next.
  const next = createMemo(() => review().next);
  const hasError = () => !!failed() && failed() === next();
  const analyzing = () => !!next() && !hasError();

  // Keep the outgoing pass visible only for its fade. The next search starts immediately.
  const [outgoing, setOutgoing] = createSignal<{ line: readonly Game[]; review: ReturnType<typeof review> }>();
  const fading = () => {
    const pass = outgoing();
    return pass?.line === props.line ? pass.review : undefined;
  };
  const displayed = () => fading() ?? review();
  const visibleLine = createMemo(() => props.line.slice(0, displayed().completed + 2));

  createEffect(() => {
    if (!outgoing()) return;
    const timer = window.setTimeout(() => setOutgoing(undefined), 180);
    onCleanup(() => window.clearTimeout(timer));
  });

  function reservedRows() {
    const startsBlack = props.line[0]?.position.turn === "black";
    const cells = count() + (startsBlack ? 1 : 0);
    return Math.min(5, Math.ceil(cells / 2));
  }

  function restart(value: number) {
    batch(() => {
      if (review().positions.length && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setOutgoing({ line: props.line, review: review() });
      }
      setFailed(undefined);
      setResults(new WeakMap());
      setMilliseconds(value);
    });
  }

  createEffect(() => {
    const game = next();
    const budget = milliseconds();
    if (!game || failed() === game) return;
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    props.analyze(game, budget, signal).then(([best]) => {
      if (signal.aborted) return;
      if (!best) throw new Error("Analysis returned no moves.");
      setResults(current => current.set(game, best));
    }).catch(error => {
      if (signal.aborted) return;
      console.error("Game analysis failed.", error);
      setFailed(game);
    });
  });

  return (
    <ToolPanel title="Analysis" enabled={open()} onToggle={() => {
      setFailed(undefined);
      setOutgoing(undefined);
      if (!open()) props.onOpen();
      setOpen(!open());
    }}
      detail={<>
        <PanelSpinner />
        <Show when={open() && count() > 0}><small>{review().completed} / {count()}</small></Show>
      </>}>
      <Show when={count() > 0}>
        <div class={styles.review} style={{ "--rows": reservedRows() }} data-clearing={!!fading()}
          inert={!props.canNavigate || !!fading()} aria-busy={loading() || analyzing()}>
          <MoveList line={visibleLine()} cursor={props.cursor} go={props.go}
            analysis={displayed().positions} analyzing={analyzing() && !fading()} />
          <AnalysisGraph line={props.line} cursor={props.cursor} go={props.go} positions={displayed().positions} />
          <Show when={opening()}>{name => <small class={styles.opening}>{name()}</small>}</Show>
        </div>
      </Show>
      <Show when={hasError()}>
        <ErrorNotice message="Analysis unavailable." action={{ label: "Retry analysis", run: () => setFailed(undefined) }} />
      </Show>
      <SearchTime milliseconds={milliseconds()} setMilliseconds={restart} />
    </ToolPanel>
  );
}
