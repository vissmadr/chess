import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import { editorPieces, presetNameLength } from "../editor-presets.ts";
import { toFen, type Piece } from "../rules/index.ts";
import { describe } from "./board/piece-art";
import type { editorDraft } from "./editor-draft";
import type { createEditorPresets } from "./editor-presets";
import { ErrorNotice } from "./ErrorNotice";
import { Icon } from "./Icon";
import { Pieces } from "./Pieces";
import layout from "./GameView.module.css";
import styles from "./EditorPresets.module.css";

type Draft = ReturnType<typeof editorDraft>;

export function EditorPresets(props: {
  store: ReturnType<typeof createEditorPresets>;
  draft: Draft;
  load: (fen: string) => void;
  restore: (draft: Draft) => void;
  stale: boolean;
}) {
  const { presets, saving, save, error } = props.store;
  const [editing, setEditing] = createSignal<{ index: number; previous: Draft }>();
  const [confirmRemoval, setConfirmRemoval] = createSignal(false);
  const [name, setName] = createSignal("");
  const [icon, setIcon] = createSignal<Piece>("N");
  let reveal: number | undefined;

  onCleanup(() => setEditing(undefined));

  function begin(index: number) {
    const preset = presets()[index];
    let number = index + 1;
    while (!preset && presets().some(item => item.name === `Preset ${number}`)) number++;
    setConfirmRemoval(false);
    setName(preset?.name ?? `Preset ${number}`);
    setIcon(preset?.icon ?? "N");
    setEditing({ index, previous: props.draft });
    if (preset) props.load(preset.fen);
  }

  function cancel() {
    const active = editing();
    if (!active || saving()) return;
    props.restore(active.previous);
    reveal = active.index;
    setEditing(undefined);
  }

  async function remove() {
    const active = editing();
    if (!active) return;
    if (!confirmRemoval()) return setConfirmRemoval(true);
    if (await save(active.index, null)) cancel();
  }

  async function submit() {
    const active = editing();
    const game = props.draft.game;
    if (!active || !game || !name().trim()) return;
    const preset = { name: name().trim(), fen: toFen(game.position), icon: icon() };
    if (await save(active.index, preset)) {
      reveal = active.index;
      setEditing(undefined);
    }
  }

  function List() {
    let list!: HTMLDivElement;
    onMount(() => {
      if (reveal === undefined) return;
      const row = list.children[reveal] ?? list.lastElementChild;
      row?.scrollIntoView({ block: "nearest" });
    });
    return (
      <div class={styles.section}>
        <header class={styles.header}>
          <h3>Presets</h3>
          <button aria-label="Add preset" disabled={saving() || props.stale} onClick={() => begin(presets().length)}>
            <Icon name="add" />Add
          </button>
        </header>
        <div ref={list} class={styles.list} role="group" aria-label="Position presets">
          <For each={presets()} fallback={<span class={styles.empty}>No saved presets</span>}>{(preset, index) => (
            <div class={styles.row}>
              <button class={styles.load} title={preset.name} aria-pressed={preset.fen === props.draft.fen}
                onClick={() => props.load(preset.fen)}>
                <Pieces pieces={[preset.icon]} /><span>{preset.name}</span>
              </button>
              <button class={styles.edit} aria-label={"Edit " + preset.name} disabled={saving()} title="Edit preset"
                onClick={() => begin(index())}><Icon name="editor" /></button>
            </div>
          )}</For>
        </div>
      </div>
    );
  }

  return (
    <>
      <Show when={error()}>{message => <ErrorNotice message={message()} />}</Show>
      <Show when={editing()} fallback={<List />}>{active => (
        <form class={styles.form} onSubmit={event => { event.preventDefault(); void submit(); }}>
          <h3>{presets()[active().index] ? "Edit preset" : "New preset"}</h3>
          <input type="text" aria-label="Preset name" maxlength={presetNameLength} value={name()}
            aria-invalid={!name().trim()} disabled={saving()} ref={input => queueMicrotask(() => input.select())}
            onInput={event => setName(event.currentTarget.value)}
            onKeyDown={event => { if (event.key === "Escape") cancel(); }} />
          <div class={styles.icons} role="group" aria-label="Preset icon">
            <For each={editorPieces}>{piece => (
              <button type="button" aria-label={describe(piece) + " icon"} title={describe(piece)}
                aria-pressed={icon() === piece} disabled={saving()} onClick={() => setIcon(piece)}>
                <Pieces pieces={[piece]} />
              </button>
            )}</For>
          </div>
          <div class={layout.pair}>
            <button type="submit" disabled={!props.draft.game || !name().trim() || saving() || props.stale}>
              {saving() ? "Saving…" : "Save"}
            </button>
            <button type="button" disabled={saving()} onClick={cancel}>Cancel</button>
          </div>
          <Show when={presets()[active().index]}>
            <button type="button" disabled={saving()} onClick={() => props.restore(active().previous)}>Use previous board</button>
            <button type="button" class={styles.remove} disabled={saving() || props.stale}
              onBlur={() => setConfirmRemoval(false)} onClick={remove}>
              {confirmRemoval() ? "Confirm removal" : "Remove preset"}
            </button>
          </Show>
        </form>
      )}</Show>
    </>
  );
}
