import { createContext, createSignal, onCleanup, onMount, Show, useContext } from "solid-js";
import type { JSX } from "solid-js";
import { Portal } from "solid-js/web";
import { Icon } from "./Icon";
import styles from "./ErrorNotice.module.css";

const Target = createContext<HTMLDivElement>();

export function ErrorStack(props: { children: JSX.Element }) {
  let target!: HTMLDivElement;
  return (
    <>
      <div ref={target} class={styles.stack} />
      <Target.Provider value={target}>{props.children}</Target.Provider>
    </>
  );
}

export function ErrorNotice(props: { message: string; action?: { label: string; run: () => void } | undefined }) {
  const target = useContext(Target);
  if (!target) throw new Error("Missing error notification area.");
  const [visible, setVisible] = createSignal(true);
  const dismiss = () => setVisible(false);
  onMount(() => {
    if (props.action) return;
    const timer = window.setTimeout(dismiss, 6000);
    onCleanup(() => window.clearTimeout(timer));
  });
  return (
    <Show when={visible()}>
      <Portal mount={target}>
        <div class={styles.notice}>
          <span role="alert">{props.message}</span>
          <Show when={props.action}>{action => (
            <button onClick={() => action().run()}>{action().label}</button>
          )}</Show>
          <button aria-label="Dismiss error" onClick={dismiss}><Icon name="cancel" /></button>
        </div>
      </Portal>
    </Show>
  );
}
