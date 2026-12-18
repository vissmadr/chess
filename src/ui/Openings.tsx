import { createEffect, createMemo, createSignal, For, Match, Show, Switch } from "solid-js";
import { openingHistory, readOpeningBook } from "../openings/index.ts";
import type { OpeningBook, OpeningLine } from "../openings/index.ts";
import { lessons } from "../openings/lessons.ts";
import { trainingStep } from "../openings/training.ts";
import type { Drill } from "../openings/training.ts";
import { createGame, lastMoveText, notation } from "../rules/index.ts";
import type { Color, Game, Move } from "../rules/index.ts";
import { OpeningExplorer } from "./OpeningExplorer";
import { PanelSpinner, ToolPanel } from "./ToolPanel";
import styles from "./Openings.module.css";
import shared from "./GameView.module.css";

const modes = ["Explore", "Practice", "Reactions", "Development", "Repertoire", "Traps"] as const;
type Mode = typeof modes[number];
type Study = Drill | "explore";
type PanelProps = {
  enabled: boolean;
  toggle: () => void;
  play: (move: Move) => boolean;
  preview: (move: Move | undefined) => void;
  leave: () => void;
  cursor: number;
  last: number;
  go: (index: number) => void;
};

async function download(file: string): Promise<unknown> {
  const response = await fetch(import.meta.env.BASE_URL + "openings/" + file + ".json");
  if (!response.ok) throw new Error(`Opening ${file} unavailable (${response.status}).`);
  return response.json();
}

function lineName(line: OpeningLine) {
  return line.eco + " · " + line.name;
}

function optionLabel(line: OpeningLine) {
  const length = line.moves.length;
  const ending = line.ending ? " · " + line.ending : "";
  return lineName(line) + " · " + length + (length === 1 ? " ply" : " plies") + ending;
}

function normalize(text: string) {
  return text.toLowerCase().normalize("NFD").replace(/[’'\u0300-\u036f]/g, "");
}

export function createOpenings(
  game: () => Game,
  study: () => Study | undefined,
  start: (line: readonly Game[], study: Study) => void,
) {
  const [book, setBook] = createSignal<OpeningBook | null>();
  const [loading, setLoading] = createSignal(false);
  const [open, setOpen] = createSignal(false);
  const [mode, setMode] = createSignal<Mode>("Explore");
  const [side, setSide] = createSignal<Color>("white");
  const [search, setSearch] = createSignal("");
  const [selected, setSelected] = createSignal<OpeningLine>();
  const [lessonIndex, setLessonIndex] = createSignal(0);
  const [hintFor, setHintFor] = createSignal<Game>();
  const drill = createMemo(() => {
    const active = study();
    if (active && active !== "explore") return active;
  });
  const step = createMemo(() => {
    const data = book();
    const active = drill();
    if (data && active && open()) return trainingStep(data, active, game());
  });

  async function load() {
    if (book() || loading()) return;
    setLoading(true);
    setBook(undefined);
    try {
      const [lines, positions] = await Promise.all([download("lines"), download("positions")]);
      const data = readOpeningBook(lines, positions);
      setSelected(data.lines.find(line => line.name === "King's Indian Attack: Wahls Defense"));
      setBook(data);
    } catch (error) {
      console.error("Could not load openings.", error);
      setBook(null);
    } finally {
      setLoading(false);
    }
  }

  function show() {
    setOpen(true);
    void load();
  }

  function begin(active: Drill) {
    setHintFor(undefined);
    start([createGame()], active);
  }

  function LinePicker(props: { lines: readonly OpeningLine[] }) {
    const catalog = props.lines.map(line => ({ line, text: normalize(lineName(line)), name: normalize(line.name) }));
    const matches = createMemo(() => {
      const query = normalize(search()).trim();
      const terms = query.split(/\s+/);
      const needsReply = mode() !== "Explore" && side() === "black";
      const results = catalog.filter(({ line, text }) =>
        (!needsReply || line.moves.length > 1) && terms.every(term => text.includes(term)));
      function rank(name: string) {
        if (name === query) return 0;
        return name.startsWith(query) ? 1 : 2;
      }
      if (query) results.sort((a, b) => rank(a.name) - rank(b.name));
      return results.map(entry => entry.line);
    });
    const line = createMemo(() => {
      const choice = selected();
      return choice && matches().includes(choice) ? choice : matches()[0];
    });
    const history = createMemo(() => {
      const choice = line();
      return choice ? openingHistory(choice) : [];
    });
    const preview = () => history().slice(1).map((snapshot, i) =>
      (i % 2 ? "" : (i / 2 + 1) + ". ") + lastMoveText(snapshot)).join(" ");

    function runLine(choice: OpeningLine) {
      const active = mode();
      if (active === "Explore") start(history(), "explore");
      if (active === "Practice" || active === "Reactions") begin({ mode: active, line: choice, side: side() });
    }

    // Reordering existing options can leave the browser's selection on a different line.
    function syncSelection(select: HTMLSelectElement) {
      createEffect(() => {
        const choice = line();
        if (choice) select.selectedIndex = matches().indexOf(choice);
      });
    }

    return (
      <div class={styles.picker}>
        <input type="search" aria-label="Find opening" placeholder="Opening name or ECO code" value={search()}
          onInput={event => {
            setSelected(undefined);
            setSearch(event.currentTarget.value);
          }} />
        <Show when={line()} fallback={<small>No matching openings</small>}>{choice => (
          <>
            <select aria-label="Opening line" ref={syncSelection}
              onChange={event => setSelected(matches()[event.currentTarget.selectedIndex])}>
              <For each={matches()}>{item => <option>{optionLabel(item)}</option>}</For>
            </select>
            <small>{preview()}</small>
            <button class={shared.primary} onClick={() => runLine(choice())}>
              {mode() === "Explore" ? "Load line" : "Start"}
            </button>
          </>
        )}</Show>
      </div>
    );
  }

  function setup(data: OpeningBook, props: PanelProps) {
    const choices = createMemo(() => lessons.filter(item => item.mode === mode() && item.side === side()));
    const lesson = () => choices()[lessonIndex()];

    return (
      <>
        <div class={styles.modes} role="group" aria-label="Opening mode">
          <For each={modes}>{item => (
            <button aria-pressed={mode() === item} onClick={() => {
              setMode(item);
              setLessonIndex(0);
            }}>{item}</button>
          )}</For>
        </div>
        <Show when={mode() !== "Explore"} fallback={
          <OpeningExplorer book={data} game={game()} play={props.play} preview={props.preview}
            cursor={props.cursor} last={props.last} go={props.go} />
        }>
          <div class={shared.row} role="group" aria-label="Practice as">
            <For each={["white", "black"] as const}>{color => (
              <button aria-pressed={side() === color} onClick={() => {
                setSide(color);
                setLessonIndex(0);
              }}>{color === "white" ? "White" : "Black"}</button>
            )}</For>
          </div>
        </Show>
        <Show when={lesson()} fallback={
          <LinePicker lines={data.lines} />
        }>{choice => (
          <div class={styles.picker}>
            <select aria-label="Opening exercise"
              onChange={event => setLessonIndex(event.currentTarget.selectedIndex)}>
              <For each={choices()}>{item => <option selected={choice() === item}>{item.name}</option>}</For>
            </select>
            <small>{choice().goal}</small>
            <button class={shared.primary} onClick={() => begin({ mode: choice().mode, lesson: choice(), side: side() })}>
              Start
            </button>
          </div>
        )}</Show>
      </>
    );
  }

  function exercise(current: Drill, props: PanelProps) {
    const status = () => step()?.status;
    const goal = "lesson" in current ? current.lesson.goal : "";
    function feedback() {
      if (status() === "miss") return "Off line";
      if (status() === "complete") return "Complete";
      if (status() === "reply") return props.cursor === props.last ? "…" : "Opponent’s turn";
      const move = step()?.moves[0];
      if (move && hintFor() === game()) return notation(game(), move);
      return "Your move";
    }

    return (
      <>
        <strong>{"line" in current ? lineName(current.line) : current.lesson.name}</strong>
        <small>{current.mode} · {current.side === "white" ? "White" : "Black"}</small>
        <div role="status" class={styles.feedback}>
          {feedback()}
          <small>{step()?.note ?? goal}</small>
        </div>
        <div class={shared.row}>
          <button onClick={props.leave}>Change</button>
          <button onClick={() => begin(current)}>Retry</button>
          <Switch fallback={<button disabled={status() !== "play"} onClick={() => setHintFor(game())}>Hint</button>}>
            <Match when={status() === "miss"}>
              <button class={shared.errorBorder} onClick={() => props.go(props.cursor - 1)}>Take back</button>
            </Match>
            <Match when={props.cursor < props.last && status() === "reply"}>
              <button onClick={() => props.go(props.cursor + 1)}>Next</button>
            </Match>
          </Switch>
        </div>
      </>
    );
  }

  function Panel(props: PanelProps) {
    return (
      <ToolPanel title="Openings" enabled={props.enabled} onToggle={props.toggle}
        detail={<PanelSpinner />}>
        <Show when={book()} fallback={
          <Show when={!loading()} fallback={<span aria-busy="true" class={shared.spoken}>Loading openings</span>}>
            <span class={shared.spoken} role="alert">Openings unavailable</span>
            <button class={shared.errorBorder} onClick={load}>Retry loading openings</button>
          </Show>
        }>{data => (
          <Show keyed when={drill()} fallback={setup(data(), props)}>
            {current => exercise(current, props)}
          </Show>
        )}</Show>
      </ToolPanel>
    );
  }

  return { Panel, book, load, open, show, close: () => setOpen(false), step };
}
