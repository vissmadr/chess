import { batch, createEffect, createMemo, createSignal, createUniqueId, Index, onCleanup, Show } from "solid-js";
import type { Analyze, Candidate } from "../engines/types.ts";
import { openingName } from "../openings/index.ts";
import type { OpeningBook } from "../openings/index.ts";
import { lastMoveText } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { reviewLine } from "./game-analysis";
import type { AnalyzedPosition } from "./game-analysis";
import { MoveList } from "./History";
import type { HistoryProps } from "./History";
import { defaultSearchMs, SearchTime } from "./SearchTime";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import styles from "./Analysis.module.css";
import shared from "./GameView.module.css";

function moveLabel(game: Game | undefined, index: number) {
  if (!index || !game?.previous) return "Start";
  const { turn, fullmove } = game.previous.position;
  return String(fullmove) + (turn === "white" ? ". " : "… ") + lastMoveText(game);
}

function Graph(props: HistoryProps & { positions: readonly AnalyzedPosition[] }) {
  const clip = createUniqueId();
  const [hover, setHover] = createSignal<number>();
  const last = () => props.line.length - 1;
  const index = () => Math.min(hover() ?? props.cursor, last());
  const point = () => props.positions[index()];
  const x = (i: number) => 100 * i / last();
  const y = (advantage: number) => 50 - advantage * .44;
  const areas = createMemo(() => {
    // Keep unscored book moves out of the evaluation curve, including after transpositions.
    type Run = { start: number; end: number; points: string };
    const runs: Run[] = [];
    let run: Run | undefined;
    for (const [i, position] of props.positions.entries()) {
      if (position.advantage === undefined) {
        run = undefined;
        continue;
      }
      const height = y(position.advantage);
      if (!run) {
        const start = i === 0 ? -5 : x(i);
        run = { start, end: start, points: `${start},100 ${start},${height}` };
        runs.push(run);
      }
      run.end = i === last() ? 105 : x(i);
      run.points += ` ${x(i)},${height}`;
      if (i === last()) run.points += ` 105,${height}`;
    }
    return runs;
  });
  const end = () => props.positions.length === props.line.length ? 105 : x(props.positions.length - 1);
  const marker = () => x(props.cursor) + "%";

  // The range clamps the value immediately, so extend it first when a move is added.
  let range!: HTMLInputElement;
  createEffect(() => {
    range.max = String(last());
    range.valueAsNumber = props.cursor;
  });

  function describePosition() {
    const current = props.positions[props.cursor];
    return [moveLabel(props.line[props.cursor], props.cursor), current?.quality, current?.score].filter(Boolean).join(", ");
  }

  return (
    <div>
      <div class={styles.readout} data-quality={point()?.quality}>
        <strong>{moveLabel(props.line[index()], index())}</strong>
        <Show when={point()?.quality}>{quality => <span>{quality()}</span>}</Show>
        <strong>{point() ? point()?.score : "…"}</strong>
      </div>
      <div class={styles.graph}>
        <svg width="100%" height="100%" aria-hidden="true">
          <Show when={areas().length > 0}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" overflow="visible">
              <clipPath id={clip}>
                <rect x="-5" width={end() + 5} height="100" />
              </clipPath>
              <g class={styles.area} clip-path={`url(#${clip})`}>
                <Index each={areas()}>{area => (
                  <>
                    <rect x={area().start} width={area().end - area().start} height="100" fill="#40474d" />
                    <polygon points={area().points + " " + area().end + ",100"} fill="#f3f2ea" />
                  </>
                )}</Index>
              </g>
            </svg>
          </Show>
          <line x2="100%" y1="50%" y2="50%" stroke="#8f999f" stroke-dasharray="3 3" />
          <rect class={styles.guide} x={x(index()) + "%"} width="1" height="100%"
            fill="#90999f" opacity={index() === props.cursor ? 0 : 1} />
          <rect class={styles.marker} x={marker()} width="2" height="100%" fill="var(--gold)" transform="translate(-1)" />
          <Index each={props.positions}>{(position, i) => (
            <Show when={position().advantage !== undefined || position().quality === "Book"}>
              <circle cx={x(i) + "%"} cy={y(position().advantage ?? 0) + "%"} data-quality={position().quality}
                r={index() === i ? 5 : last() > 50 ? 2 : 3.5} />
            </Show>
          )}</Index>
        </svg>
        <input ref={range} type="range" min="0"
          aria-label="Game analysis graph" aria-valuetext={describePosition()}
          onPointerMove={event => {
            if (event.pointerType !== "mouse") return;
            const bounds = event.currentTarget.getBoundingClientRect();
            const fraction = (event.clientX - bounds.left - 6) / (bounds.width - 12);
            setHover(Math.max(0, Math.round(fraction * last())));
          }}
          onPointerLeave={() => setHover(undefined)} onKeyDown={() => setHover(undefined)}
          onInput={event => props.go(event.currentTarget.valueAsNumber)} />
      </div>
    </div>
  );
}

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
          <Graph line={props.line} cursor={props.cursor} go={props.go} positions={displayed().positions} />
          <Show when={opening()}>{name => <small class={styles.opening}>{name()}</small>}</Show>
        </div>
      </Show>
      <Show when={hasError()}>
        <button class={shared.errorBorder} onClick={() => setFailed(undefined)}>Retry analysis</button>
      </Show>
      <span class={shared.spoken} role="alert">{hasError() ? "Analysis unavailable" : ""}</span>
      <SearchTime milliseconds={milliseconds()} setMilliseconds={restart} />
    </ToolPanel>
  );
}
