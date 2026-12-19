import { createSignal, onMount, Show } from "solid-js";
import { readOpeningBook } from "../openings/index.ts";
import type { OpeningBook } from "../openings/index.ts";
import styles from "./GameView.module.css";

async function download(file: string): Promise<unknown> {
  const response = await fetch(import.meta.env.BASE_URL + "openings/" + file + ".json");
  if (!response.ok) throw new Error(`Opening ${file} unavailable (${response.status}).`);
  return response.json();
}

export function createOpeningBook() {
  const [book, setBook] = createSignal<OpeningBook | null>();
  let loading = false;

  async function load() {
    if (book() || loading) return;
    loading = true;
    setBook(undefined);
    try {
      const [lines, positions] = await Promise.all([download("lines"), download("positions")]);
      setBook(readOpeningBook(lines, positions));
    } catch (error) {
      console.error("Could not load openings.", error);
      setBook(null);
    } finally {
      loading = false;
    }
  }

  function Status() {
    onMount(load);
    return (
      <Show when={!book()}>
        <Show when={book() === null} fallback={<span aria-busy="true" class={styles.spoken}>Loading openings</span>}>
          <span class={styles.spoken} role="alert">Openings unavailable</span>
          <button class={styles.errorBorder} onClick={load}>Retry loading openings</button>
        </Show>
      </Show>
    );
  }

  return { book, load, Status };
}
