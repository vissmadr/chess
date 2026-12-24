import { createContext, createMemo, createSignal, For, Show, useContext } from "solid-js";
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
  { title: "Analysis", icon: "analysis", views: ["Analysis"] },
  { title: "Workout", icon: "workout", views: ["Workout"] },
  { title: "Settings", icon: "settings", views: ["Settings"] },
] as const;

export type Tool = typeof groups[number]["views"][number];

type SelectTool = (tool: Tool) => void;

const modeLabels: Partial<Record<Tool, string>> = { Puzzles: "Practice" };

const toolKeys = "1234567890";
const PanelsContext = createContext<() => Tool>();

function useSelectedTool() {
  const selected = useContext(PanelsContext);
  if (!selected) throw new Error("Missing game panels.");
  return selected;
}

export function createPanelShortcuts() {
  let navigation!: HTMLElement;

  function handleShortcut(event: KeyboardEvent) {
    if (event.shiftKey || event.key.length !== 1) return;
    const index = toolKeys.indexOf(event.key);
    if (index < 0) return;
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type !== "range" && target.type !== "checkbox") return;
    if (target instanceof HTMLElement && target.isContentEditable) return;
    const button = navigation.children[index];
    if (!(button instanceof HTMLButtonElement)) return;
    event.preventDefault();
    if (event.repeat) return;
    button.scrollIntoView({ block: "nearest" });
    if (button.getAttribute("aria-pressed") !== "true") button.click();
  }

  function Panels(props: {
    inert: boolean;
    progress: JSX.Element;
    programs: boolean;
    selected: Tool;
    select: SelectTool;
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
      <PanelsContext.Provider value={() => props.selected}>
        <div class={styles.panels} inert={props.inert}>
          <ErrorStack>
            {props.progress}
            <aside class={styles.tools} aria-label="Game tools">
              <div class={styles.panel}>
                <nav ref={navigation} class={styles.navigation} aria-label="Select tool">
                  <For each={available}>{(group, index) => (
                    <ToolButton title={group.title} icon={group.icon} views={group.views} shortcut={toolKeys[index()]}
                      selected={current() === group} select={props.select} />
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

  return { handleShortcut, Panels };
}

function ToolButton(props: {
  title: string;
  icon: typeof groups[number]["icon"];
  views: readonly Tool[];
  shortcut: string | undefined;
  selected: boolean;
  select: SelectTool;
}) {
  const selected = useSelectedTool();
  const [preview, setPreview] = createSignal(false);
  const lastView = createMemo<Tool | undefined>(previous => props.selected ? selected() : previous);

  function open() {
    const view = lastView() ?? props.views[0];
    if (!view) throw new Error("Missing panel view.");
    setPreview(false);
    props.select(view);
  }

  return (
    <button aria-label={props.title} aria-pressed={props.selected}
      aria-keyshortcuts={props.shortcut} data-preview={preview()}
      onPointerEnter={event => setPreview(event.pointerType !== "touch")}
      onPointerLeave={() => setPreview(false)}
      onFocus={event => setPreview(event.currentTarget.matches(":focus-visible"))}
      onBlur={() => setPreview(false)} onClick={open}>
      <Icon name={props.icon} />
      <Show when={props.title === "Play" || props.title === "Drills"}><PanelSpinner /></Show>
    </button>
  );
}

export function PanelSpinner() {
  return <span class={styles.spinner} aria-hidden="true" />;
}

export function useTool(title: Tool) {
  const selected = useSelectedTool();
  return createMemo(() => selected() === title);
}

export function ToolPanel(props: { title: Tool; children: JSX.Element }) {
  const selected = useSelectedTool();
  return (
    <Show when={selected() === props.title}>
      <section class={styles.tool} aria-label={props.title}>
        {props.children}
      </section>
    </Show>
  );
}

export function StatsFrame(props: {
  detail: JSX.Element;
  action: JSX.Element;
  children: JSX.Element;
}) {
  return (
    <section class={styles.panel} aria-label="Stats">
      <h2>
        <Icon name="trophy" />
        <span>Stats</span>
        {props.detail}
        {props.action}
      </h2>
      {props.children}
    </section>
  );
}
