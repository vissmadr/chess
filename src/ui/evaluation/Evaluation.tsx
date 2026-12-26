import { createEffect, createMemo, createSignal, Index, mapArray, on, onCleanup, Show } from "solid-js";
import type { Evaluate, Candidate } from "../../engines/types.ts";
import type { OpeningBook } from "../../openings/index.ts";
import type { Game } from "../../rules/index.ts";
import { isStandardStart, replyCards, reviewCards, reviewLine, reviewSearches } from "./game-evaluation";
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
  const standardStart = createMemo(() => open() && isStandardStart(props.line[0]));
  const atStart = () => standardStart() && props.cursor === 0;
  const graphPositions = createMemo(() => {
    const positions = review().positions;
    if (!standardStart() || !count()) return positions;
    const graph = positions.slice();
    graph[0] = { quality: undefined, advantage: 0 };
    return graph;
  });
  const position = () => review().positions[props.cursor];
  function bookForMove(index: number) {
    if (review().lastBook > 0 && index <= review().lastBook) return props.book ?? undefined;
  }

  const cards = createMemo(() => {
    const game = selected();
    const current = position();
    if (!game) return;
    if (atStart()) return reviewCards(game, null, { quality: undefined }, [], props.book ?? undefined);
    if (!current) return;
    // A puzzle or an Analysis exercise can start after a setup move outside this line.
    const before = props.line[props.cursor - 1] ?? game;
    const move = props.cursor ? game.lastMove : null;
    const candidates = results().get(before) ?? [];
    return reviewCards(before, move, current, candidates, bookForMove(props.cursor));
  });
  const replies = createMemo(() => {
    const game = selected();
    if (!game || !props.cursor || !position()?.quality) return [];
    // The last book position gets a live search when the recorded line leaves theory.
    const replyIndex = Math.min(props.cursor + 1, count());
    return replyCards(game, results().get(game) ?? [], bookForMove(replyIndex));
  });
  const limit = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 1) - 1));
  const hasError = () => {
    const game = failed();
    return !!game && review().pending.has(game);
  };
  const searches = createMemo<Game[]>(running => {
    if (!open() || hasError()) return [];
    // Keep an in-flight starting search if the first move beats the opening download.
    if (waitingForBook()) return running.filter(game => game === props.line[0] && !results().has(game));
    return reviewSearches(props.line, props.cursor, review().pending, running, limit);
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
          evaluation={review().positions} searches={searches()} />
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
          positions={graphPositions()} lastBook={review().lastBook} />
        <OutcomeBar active={open()} neutral={atStart()} chances={position()?.outcomes} />
      </div>
      <Show when={hasError()}>
        <ErrorNotice message="Evaluation unavailable." action={{ label: "Retry evaluation", run: () => setFailed(undefined) }} />
      </Show>
    </ToolPanel>
  );
}
