import { createContext, createMemo, createSignal, For, Show, useContext } from "solid-js";
import { tools, type Tool } from "../tools.ts";
import { tabKeys, type Command } from "./hotkeys";
import type { JSX } from "solid-js";
import { ErrorStack } from "./ErrorNotice";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

type SelectTool = (tool: Tool) => void;

type Shortcut = (command: Command) => string | undefined;
const PanelsContext = createContext<{ selected: () => Tool; shortcut: Shortcut }>();

function usePanels() {
  const panels = useContext(PanelsContext);
  if (!panels) throw new Error("Missing game panels.");
  return panels;
}

export function useShortcut() {
  return usePanels().shortcut;
}

export function createPanelShortcuts(shortcut: Shortcut, select: SelectTool) {
  let navigation!: HTMLElement;

  function open(tool: Tool) {
    const index = tools.findIndex(item => item.title === tool);
    navigation.children[index]?.scrollIntoView({ block: "nearest" });
    select(tool);
  }

  function Panels(props: {
    inert: boolean;
    progress: JSX.Element;
    selected: Tool;
    children: JSX.Element;
  }) {
    return (
      <PanelsContext.Provider value={{ selected: () => props.selected, shortcut }}>
        <div class={styles.panels} inert={props.inert}>
          <ErrorStack>
            {props.progress}
            <aside class={styles.tools} aria-label="Game tools">
              <div class={styles.panel}>
                <nav ref={navigation} class={styles.navigation} aria-label="Select tool">
                  <For each={tools}>{(tool, index) => (
                    <ToolButton title={tool.title} icon={tool.icon} shortcut={tabKeys[index()]}
                      selected={props.selected === tool.title} select={select} />
                  )}</For>
                </nav>
                {props.children}
              </div>
            </aside>
          </ErrorStack>
        </div>
      </PanelsContext.Provider>
    );
  }

  return { open, Panels };
}

function ToolButton(props: {
  title: Tool;
  icon: typeof tools[number]["icon"];
  shortcut: string | undefined;
  selected: boolean;
  select: SelectTool;
}) {
  const [preview, setPreview] = createSignal(false);

  function open() {
    setPreview(false);
    props.select(props.title);
  }

  return (
    <button aria-label={props.title} aria-pressed={props.selected}
      aria-keyshortcuts={props.shortcut} data-preview={preview()}
      onPointerEnter={event => setPreview(event.pointerType !== "touch")}
      onPointerLeave={() => setPreview(false)}
      onFocus={event => setPreview(event.currentTarget.matches(":focus-visible"))}
      onBlur={() => setPreview(false)} onClick={open}>
      <Icon name={props.icon} />
      <Show when={props.title === "Programs" || props.title === "Endgames"}><PanelSpinner /></Show>
    </button>
  );
}

export function PanelSpinner() {
  return <span class={styles.spinner} aria-hidden="true" />;
}

export function useTool(title: Tool) {
  const { selected } = usePanels();
  return createMemo(() => selected() === title);
}

export function ToolPanel(props: { title: Tool; children: JSX.Element }) {
  const { selected } = usePanels();
  return (
    <Show when={selected() === props.title}>
      <section class={styles.tool} aria-label={props.title}>
        {props.children}
      </section>
    </Show>
  );
}
