import { createEffect, createMemo, createSignal, Index, mapArray, on, onCleanup, Show } from "solid-js";
import type { Evaluate, Candidate } from "../../engines/types.ts";
import type { OpeningBook } from "../../openings/index.ts";
import type { Game } from "../../rules/index.ts";
import type { EvaluatedPosition } from "./game-evaluation";
import { replyCards, reviewCards, reviewLine, reviewSearches, startingEvaluation } from "./game-evaluation";
import { ErrorNotice } from "../ErrorNotice";
import { MoveList } from "../History";
import type { HistoryProps } from "../History";
import { ToolPanel, useTool } from "../ToolPanel";
import { EvaluationGraph } from "./EvaluationGraph";
import { MoveGradeIcon } from "./MoveGradeIcon";
import { OutcomeBar } from "./OutcomeBar";
import styles from "./Evaluation.module.css";

export function Evaluation(props: HistoryProps & {
  evaluate: Evaluate;
  other: readonly Game[] | undefined;
  variation: boolean;
  onGrade: (quality: EvaluatedPosition["quality"]) => void;
  milliseconds: number;
  book: OpeningBook | null | undefined;
}) {
  const open = useTool("Evaluation");
  const [results, setResults] = createSignal(new WeakMap<Game, readonly Candidate[]>(), { equals: false });
  const [failed, setFailed] = createSignal<Game>();
  const count = () => props.line.length - 1;
  const waitingForBook = () => count() > 0 && props.book === undefined;
  const review = createMemo(() => {
    const line = open() && !waitingForBook() ? props.line : [];
    return reviewLine(line, results(), props.book);
  });
  const selected = () => props.line[props.cursor];
  const start = createMemo(() => open() ? startingEvaluation(props.line[0]) : undefined);
  const displayPositions = createMemo(() => {
    const positions = review().positions;
    const initial = start();
    if (!initial) return positions;
    const display = positions.slice();
    display[0] = initial;
    return display;
  });
  const position = () => displayPositions()[props.cursor];

  createEffect(() => props.onGrade(position()?.quality));

  const cards = createMemo(() => {
    const game = selected();
    const current = position();
    if (!game || !current || props.book === undefined) return;
    if (!props.cursor && start()) return reviewCards(game, null, current, [], props.book ?? undefined);
    // A puzzle can start after a setup move outside this line.
    const before = props.line[props.cursor - 1] ?? game;
    const move = props.cursor ? game.lastMove : null;
    const candidates = results().get(before) ?? [];
    return reviewCards(before, move, current, candidates, props.book ?? undefined);
  });
  const replies = createMemo(() => {
    const game = selected();
    if (!game || !props.cursor || !position()?.quality) return [];
    return replyCards(game, results().get(game) ?? [], props.book ?? undefined);
  });
  const limit = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 1) - 1));
  const hasError = () => {
    const game = failed();
    return !!game && review().pending.has(game);
  };
  const background = createMemo(() => {
    const line = props.other;
    if (!open() || !line || line === props.line || waitingForBook()) return;
    return reviewLine(line, results(), props.book).pending;
  });
  const searches = createMemo<Game[]>(running => {
    if (!open() || hasError()) return [];
    // Keep an in-flight starting search if the first move beats the opening download.
    if (waitingForBook()) return running.filter(game => game === props.line[0] && !results().has(game));
    const pending = new Set(review().pending);
    // Finish both lines within one worker budget, giving new slots to the visible line first.
    for (const game of background() ?? []) {
      if (game !== failed()) pending.add(game);
    }
    return reviewSearches(props.line, props.cursor, pending, running, limit);
  }, []);

  createEffect(on([() => props.evaluate, () => props.milliseconds], () => setResults(new WeakMap()), { defer: true }));

  function search(game: Game) {
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => controller.abort());
    props.evaluate(game, props.milliseconds, signal).then(candidates => {
      if (signal.aborted) return;
      if (!candidates.length) throw new Error("Evaluation returned no moves.");
      setResults(current => current.set(game, candidates));
    }).catch(error => {
      if (signal.aborted) return;
      console.error("Game evaluation failed.", error);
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
    <ToolPanel title="Evaluation">
      <div class={styles.review}>
        <MoveList line={props.line} cursor={props.cursor} go={props.go}
          mainLine={props.variation ? props.other : undefined} evaluation={review().positions} searches={searches()} />
        <div class={styles.alternatives} aria-label="Move suggestions" role="list">
          <Show when={!cards()?.length}>
            <div aria-hidden="true" />
            <div aria-hidden="true" />
            <div aria-hidden="true" />
          </Show>
          <Index each={cards()}>{(option, index) => (
            <div role="listitem" data-quality={option().quality} aria-current={props.cursor > 0 && index === 0 ? "true" : undefined}>
              <strong class={styles.gradedMove}>
                <Show when={option().quality}>{grade => <MoveGradeIcon quality={grade()} />}</Show>
                {option().label}
              </strong>
              <small>{option().quality ?? "…"}</small>
            </div>
          )}</Index>
        </div>
        <div class={`${styles.alternatives} ${styles.replies}`} role="list" aria-hidden={!replies().length}
          aria-label={selected()?.position.turn === "white" ? "Next moves for White" : "Next moves for Black"}>
          <Index each={replies().length ? replies() : [undefined]}>{option => (
            <div role="listitem" data-quality={option()?.quality} aria-description={option()?.quality}>
              <Show when={option()}>{move => (
                <strong class={styles.gradedMove}>
                  <MoveGradeIcon quality={move().quality} />
                  {move().label}
                </strong>
              )}</Show>
            </div>
          )}</Index>
        </div>
        <EvaluationGraph line={props.line} cursor={props.cursor} go={props.go}
          positions={displayPositions()} />
        <OutcomeBar active={open()} chances={position()?.outcomes} />
      </div>
      <Show when={hasError()}>
        <ErrorNotice message="Evaluation unavailable." action={{ label: "Retry evaluation", run: () => setFailed(undefined) }} />
      </Show>
    </ToolPanel>
  );
}
