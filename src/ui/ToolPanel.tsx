import { createContext, createMemo, createSignal, For, Show, useContext } from "solid-js";
import { tools, type Tool } from "../tools.ts";
import type { JSX } from "solid-js";
import { ErrorStack } from "./ErrorNotice";
import { Icon } from "./Icon";
import styles from "./GameView.module.css";

type SelectTool = (tool: Tool) => void;

const toolKeys = "1234567890";
const PanelsContext = createContext<() => Tool>();

function useSelectedTool() {
  const selected = useContext(PanelsContext);
  if (!selected) throw new Error("Missing game panels.");
  return selected;
}

export function createPanelShortcuts(programs: boolean, select: SelectTool) {
  const available = tools.filter(tool => tool.title !== "Programs" || programs);
  let navigation!: HTMLElement;

  function handleShortcut(event: KeyboardEvent) {
    if (event.shiftKey || event.key.length !== 1) return;
    const index = toolKeys.indexOf(event.key);
    if (index < 0) return;
    const target = event.target;
    if (target instanceof HTMLInputElement && target.type !== "range" && target.type !== "checkbox") return;
    if (target instanceof HTMLElement && target.isContentEditable) return;
    const tool = available[index];
    if (!tool) return;
    event.preventDefault();
    if (event.repeat) return;
    navigation.children[index]?.scrollIntoView({ block: "nearest" });
    select(tool.title);
  }

  function Panels(props: {
    inert: boolean;
    progress: JSX.Element;
    selected: Tool;
    children: JSX.Element;
  }) {
    return (
      <PanelsContext.Provider value={() => props.selected}>
        <div class={styles.panels} inert={props.inert}>
          <ErrorStack>
            {props.progress}
            <aside class={styles.tools} aria-label="Game tools">
              <div class={styles.panel}>
                <nav ref={navigation} class={styles.navigation} aria-label="Select tool">
                  <For each={available}>{(tool, index) => (
                    <ToolButton title={tool.title} icon={tool.icon} shortcut={toolKeys[index()]}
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

  return { handleShortcut, Panels };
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
