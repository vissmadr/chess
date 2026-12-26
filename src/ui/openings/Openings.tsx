import { createEffect, createMemo, createSignal, For, on, Show } from "solid-js";
import { repertoireIdea } from "../../openings/ideas.ts";
import type { OpeningBook } from "../../openings/index.ts";
import { acceptsMove, repertoireName, trainingHint } from "../../openings/training.ts";
import type { TrainingLine } from "../../openings/training.ts";
import { squareName } from "../../rules/index.ts";
import type { Color, Game, Move } from "../../rules/index.ts";
import { shortcutTitle } from "../hotkeys";
import { useShortcut } from "../ToolPanel";
import styles from "../GameView.module.css";
import openingStyles from "./Openings.module.css";

export function createOpenings(
  book: () => OpeningBook | null | undefined,
  game: () => Game,
  session: () => TrainingLine | undefined,
  atEnd: () => boolean,
  chooseSide: (side: Color, start: "here" | "new" | "next") => void,
) {
  const [hints, setHints] = createSignal(0);
  const step = createMemo(() => {
    const data = book();
    const active = session();
    if (data && active) return active.step(data, game(), atEnd());
  });
  const reply = createMemo(() => {
    const current = step();
    if (current?.status === "reply") return current.move;
  });
  createEffect(on(step, () => setHints(0)));
  const hint = createMemo(() => trainingHint(step(), hints()));

  function reveal() {
    setHints(count => Math.min(2, count + 1));
  }

  function accept(move: Move) {
    if (acceptsMove(step(), move)) return true;
    reveal();
    return false;
  }

  const complete = () => step()?.status === "complete";
  const canStart = () => !!book() && (!step() || complete());

  function next() {
    const active = session();
    if (active && book()) chooseSide(active.side, complete() ? "next" : "new");
  }

  function startOrAdvance() {
    if (canStart()) next();
  }

  function Controls(props: { play: (move: Move) => boolean }) {
    const shortcut = useShortcut();
    const variation = createMemo(() => {
      const data = book();
      const active = session();
      if (data && active) return repertoireName(data, active.side, game());
    });
    const nextLabel = () => complete() ? "Next line" : "New line";
    const review = () => {
      const current = step();
      if (current?.status === "review") return current.move;
    };

    return (
      <>
        <div class={styles.pair} role="group" aria-label="Practice as">
          <For each={["white", "black"] as const}>{color => {
            const selected = () => session()?.side === color;
            const fromHere = () => !game().result && !!book()?.positions.get(game().key)?.[color];
            return (
              <button disabled={!book()} aria-pressed={selected()}
                title={selected() ? undefined : fromHere() ? "Practice from here" : "Start a new line"}
                onClick={() => !selected() && chooseSide(color, fromHere() ? "here" : "new")}>
                {color === "white" ? "White" : "Black"}
              </button>
            );
          }}</For>
        </div>
        <div class={styles.pair}>
          <Show when={review()} fallback={
            <button disabled={step()?.status !== "play" || hints() >= 2} onClick={reveal}>Hint</button>
          }>{move => (
            <button onClick={() => props.play(move())}>Random reply</button>
          )}</Show>
          <button disabled={!book()} class={complete() ? styles.primary : ""}
            aria-keyshortcuts={canStart() ? shortcut("Start / Advance") : undefined}
            title={canStart() ? shortcutTitle(nextLabel(), shortcut("Start / Advance")) : nextLabel()} onClick={next}>
            {nextLabel()}
          </button>
        </div>
        <Show when={variation()}>{name => (
          <div class={openingStyles.idea} role="status" aria-atomic="true">
            <strong>{name()}</strong>
            <Show when={repertoireIdea(name())}>{idea => <p>{idea()}</p>}</Show>
          </div>
        )}</Show>
        <span class={styles.spoken} role="status">
          {complete() && "Line complete"}
          <Show when={hint()} keyed>{({ from, to }) => {
            return to === undefined ? "Move from " + squareName(from) : squareName(from) + " to " + squareName(to);
          }}</Show>
        </span>
      </>
    );
  }

  return { Controls, reply, hint, accept, complete, startOrAdvance };
}
