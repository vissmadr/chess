import { createMemo, createSignal, For, Show } from "solid-js";
import { drillResult, drills } from "../drills.ts";
import type { DrillSession } from "../drills.ts";
import type { Game } from "../rules/index.ts";
import styles from "./GameView.module.css";

const groups = [...new Set(drills.map(drill => drill.group))];

export function createDrills(
  session: () => DrillSession | undefined,
  game: () => Game,
  start: (selection: DrillSession) => void,
) {
  const first = drills[0];
  if (!first) throw new Error("Missing first drill.");
  const [setup, setSetup] = createSignal<DrillSession>({ drill: first, index: 0, side: "white" });
  const selected = () => session() ?? setup();
  const result = createMemo(() => {
    const current = session();
    if (current) return drillResult(current, game());
  });

  function select(selection: DrillSession) {
    if (session()) start(selection);
    else setSetup(selection);
  }

  function chooseDrill(name: string) {
    const drill = drills.find(item => item.name === name);
    if (!drill) throw new Error("Unknown drill " + name);
    select({ drill, index: 0, side: selected().side });
  }

  function next() {
    const { drill, index, side } = selected();
    start({ drill, index: (index + 1) % drill.positions.length, side });
  }

  function retry() {
    const current = session();
    if (current) start(current);
  }

  function startOrAdvance() {
    if (!session() || result() === "Try again") start(selected());
    else if (result() === "Complete") next();
  }

  function Controls() {
    const [hint, setHint] = createSignal(false);
    const drill = () => selected().drill;
    const complete = () => result() === "Complete";
    const missed = () => result() === "Try again";
    return (
      <>
        <select class={styles.picker} aria-label="Drill" onChange={event => chooseDrill(event.currentTarget.value)}>
          <For each={groups}>{group => (
            <optgroup label={group}>
              <For each={drills.filter(item => item.group === group)}>{item => (
                <option selected={drill() === item}>{item.name}</option>
              )}</For>
            </optgroup>
          )}</For>
        </select>
        <div class={styles.pair} role="group" aria-label="Play as">
          <For each={["white", "black"] as const}>{side => (
            <button aria-pressed={selected().side === side}
              onClick={() => side !== selected().side && select({ ...selected(), side })}>
              {side === "white" ? "White" : "Black"}
            </button>
          )}</For>
        </div>
        <div class={styles.row} role="group" aria-label="Starting position">
          <For each={drill().positions}>{(_, index) => (
            <button aria-label={"Position " + (index() + 1)} aria-pressed={selected().index === index()}
              onClick={() => index() !== selected().index && select({ ...selected(), index: index() })}>
              {index() + 1}
            </button>
          )}</For>
        </div>
        <div class={styles.objective}>
          <strong role="status">{result() ?? drill().goal}</strong>
          <button aria-expanded={hint()} onClick={() => setHint(value => !value)}>Hint</button>
        </div>
        <Show when={hint()}><small>{drill().hint}</small></Show>
        <Show when={session()} fallback={
          <button class={styles.primary} aria-keyshortcuts="S" title="Start (S)" onClick={startOrAdvance}>Start</button>
        }>
          <div class={styles.pair}>
            <button class={missed() ? styles.primary : ""} aria-keyshortcuts={missed() ? "S Shift+S" : "Shift+S"}
              title={missed() ? "Retry (S or Shift+S)" : "Retry (Shift+S)"} onClick={retry}>Retry</button>
            <button class={complete() ? styles.primary : ""} aria-keyshortcuts={complete() ? "S" : undefined}
              title={complete() ? "Next position (S)" : "Next position"} onClick={next}>Next position</button>
          </div>
        </Show>
      </>
    );
  }

  return { Controls, result, startOrAdvance, retry };
}
