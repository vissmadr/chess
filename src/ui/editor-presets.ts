import { createSignal } from "solid-js";
import { readPresets, updatePreset, type EditorPreset } from "../editor-presets.ts";
import { ProfileChanged, savePreset } from "./local-progress.ts";
import type { Progress } from "./progress.ts";

const storageKey = "chess.editorPresets";

function browserPresets() {
  const stored = localStorage.getItem(storageKey);
  return stored === null ? [] : readPresets(JSON.parse(stored));
}

export function createEditorPresets(progress: Progress) {
  const [presets, setPresets] = createSignal(progress.profile?.presets ?? []);
  const [saving, setSaving] = createSignal(false);
  const [error, setError] = createSignal("");

  if (!progress.profile) {
    try {
      setPresets(browserPresets());
    } catch (error) {
      console.error(error);
      setError("Could not read browser presets.");
    }
  }

  async function save(index: number, preset: EditorPreset | null) {
    if (saving() || progress.stale()) return false;
    const previous = presets()[index] ?? null;
    setSaving(true);
    setError("");
    try {
      if (progress.profile) {
        setPresets(await savePreset(index, previous, preset));
      } else {
        const updated = updatePreset(browserPresets(), index, previous, preset);
        if (!updated) {
          setError("Presets changed in another tab. Reload before editing.");
          return false;
        }
        localStorage.setItem(storageKey, JSON.stringify(updated));
        setPresets(updated);
      }
      return true;
    } catch (error) {
      console.error(error);
      if (error instanceof ProfileChanged) progress.setStale(true);
      else setError("Could not save preset. Try again.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { presets, saving, error, save };
}
