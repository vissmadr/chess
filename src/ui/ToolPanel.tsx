import { createContext, createMemo, createSignal, For, onCleanup, Show, useContext } from "solid-js";
import type { JSX } from "solid-js";
import { ErrorStack } from "./ErrorNotice";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

const groups = [
  { title: "Editor", icon: "editor", views: ["Editor"] },
  { title: "Play", icon: "moves", views: ["Play"] },
  { title: "Puzzles", icon: "puzzle", views: ["Puzzles", "Programs"] },
  { title: "Drills", icon: "target", views: ["Drills"] },
  { title: "Openings", icon: "book", views: ["Explore", "Repertoire"] },
  { title: "Coordinates", icon: "coordinates", views: ["Coordinates"] },
  { title: "Analysis", icon: "analysis", views: ["Analysis", "Evaluation"] },
  { title: "Settings", icon: "settings", views: ["Settings"] },
] as const;

export type Tool = typeof groups[number]["views"][number];

const modeLabels: Partial<Record<Tool, string>> = { Analysis: "Game", Evaluation: "Position", Puzzles: "Practice" };

const keys = {
  Editor: "E", Play: "M C", Puzzles: "P", Programs: "G", Drills: "D", Explore: "X",
  Repertoire: "R", Coordinates: "O", Analysis: "A", Evaluation: "V", Settings: "N",
};

const PanelsContext = createContext<{
  selected: () => Tool;
  grouped: () => boolean;
  active: () => boolean;
  register: (key: string, button: HTMLButtonElement, run?: () => void) => void;
}>();

function usePanels() {
  const panels = useContext(PanelsContext);
  if (!panels) throw new Error("Missing game panels.");
  return panels;
}

export function createPanelShortcuts() {
  const [active, setActive] = createSignal(false);
  const shortcuts = new Map<string, () => void>();

  function register(key: string, button: HTMLButtonElement, run = () => button.click()) {
    if (shortcuts.has(key)) throw new Error("Duplicate panel shortcut " + key);
    shortcuts.set(key, () => {
      button.scrollIntoView({ block: "nearest" });
      run();
    });
    onCleanup(() => shortcuts.delete(key));
  }

  function handleShortcut(event: KeyboardEvent, key: string, promoting: boolean) {
    if (key === "w" && (!promoting || active())) {
      event.preventDefault();
      if (!event.repeat) setActive(value => !value);
      return;
    }
    if (!active() || promoting) return;
    const run = shortcuts.get(key.toUpperCase());
    if (!run) return;
    event.preventDefault();
    if (event.repeat) return;
    run();
  }

  function Panels(props: {
    inert: boolean;
    progress: JSX.Element;
    programs: boolean;
    hasMoves: boolean;
    selected: Tool;
    select: (tool: Tool) => void;
    children: JSX.Element;
  }) {
    const available = groups.map(group => ({
      ...group, views: group.views.filter(view => view !== "Programs" || props.programs),
    }));
    const current = createMemo(() => {
      const group = available.find(group => group.views.includes(props.selected));
      if (!group) throw new Error("Missing tool group for " + props.selected);
      return group;
    });

    const grouped = () => current().views.length > 1;

    return (
      <PanelsContext.Provider value={{ active, register, grouped, selected: () => props.selected }}>
        <div class={styles.panels} inert={props.inert} aria-keyshortcuts="W">
          <span class={styles.spoken} role="status">{active() ? "Panel shortcuts on" : "Panel shortcuts off"}</span>
          <ErrorStack>
            {props.progress}
            <aside class={styles.tools} aria-label="Game tools">
              <div class={styles.panel}>
                <nav class={styles.navigation} aria-label="Select tool">
                  <For each={available}>{group => (
                    <ToolButton title={group.title} icon={group.icon} views={group.views}
                      selected={current() === group} select={props.select} hasMoves={props.hasMoves} />
                  )}</For>
                </nav>
                <Show when={grouped()}>
                  <div class={styles.modes} role="group" aria-label={current().title}>
                    <For each={current().views}>{view => (
                      <button aria-pressed={props.selected === view}
                        onClick={() => props.selected !== view && props.select(view)}>
                        {modeLabels[view] ?? view}
                        <PanelSpinner />
                      </button>
                    )}</For>
                  </div>
                </Show>
                {props.children}
              </div>
            </aside>
          </ErrorStack>
        </div>
      </PanelsContext.Provider>
    );
  }

  return { active, handleShortcut, Panels };
}

function ToolButton(props: {
  title: string;
  icon: typeof groups[number]["icon"];
  views: readonly Tool[];
  selected: boolean;
  select: (tool: Tool) => void;
  hasMoves: boolean;
}) {
  const panels = usePanels();
  const [preview, setPreview] = createSignal(false);
  const lastView = createMemo<Tool | undefined>(previous => props.selected ? panels.selected() : previous);
  const letters = props.views.map(view => keys[view]).join(" ");

  function select(view: Tool) {
    setPreview(false);
    props.select(view);
  }

  function register(button: HTMLButtonElement) {
    for (const view of props.views) {
      for (const key of keys[view].split(" ")) panels.register(key, button, () => select(view));
    }
  }

  function open() {
    if (props.selected) return select(panels.selected());
    const first = lastView() ?? props.views[0];
    if (!first) throw new Error("Missing panel view.");
    select(first === "Analysis" && !props.hasMoves ? "Evaluation" : first);
  }

  return (
    <button ref={register} aria-label={props.title} aria-pressed={props.selected}
      aria-keyshortcuts={panels.active() ? letters : undefined} data-preview={preview()}
      onPointerEnter={event => setPreview(event.pointerType !== "touch")}
      onPointerLeave={() => setPreview(false)}
      onFocus={event => setPreview(event.currentTarget.matches(":focus-visible"))}
      onBlur={() => setPreview(false)} onClick={open}>
      <Icon name={props.icon} />
      <Show when={panels.active()}><span>{letters}</span></Show>
    </button>
  );
}

export function PanelSpinner() {
  return <span class={styles.spinner} aria-hidden="true" />;
}

export function useTool(title: Tool) {
  const panels = usePanels();
  return createMemo(() => panels.selected() === title);
}

export function ToolPanel(props: { title: Tool; detail?: JSX.Element; children: JSX.Element }) {
  const panels = usePanels();
  return (
    <Show when={panels.selected() === props.title}>
      <section class={styles.tool} aria-label={props.title}>
        <Show when={!panels.grouped()}><h2>{props.title}{props.detail}</h2></Show>
        {props.children}
      </section>
    </Show>
  );
}

export function StatsFrame(props: {
  detail: JSX.Element;
  action: JSX.Element;
  enabled: boolean;
  onToggle: () => void;
  children: JSX.Element;
}) {
  const panels = usePanels();
  return (
    <section class={styles.panel} aria-label="Stats">
      <h2>
        <button ref={button => panels.register("T", button)} class={styles.toggle} aria-label="Stats"
          aria-expanded={props.enabled} aria-keyshortcuts={panels.active() ? "T" : undefined} onClick={props.onToggle}>
          <Icon name="trophy" />
          <span>S<span class={styles.shortcut}>t</span>ats</span>
          {props.detail}
        </button>
        {props.action}
      </h2>
      <Show when={props.enabled}>{props.children}</Show>
    </section>
  );
}
