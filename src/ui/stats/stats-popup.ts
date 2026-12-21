import { createSignal, onCleanup } from "solid-js";
import type { JSX } from "solid-js";

export function createStatsPopup<T extends object>() {
  const [preview, setPreview] = createSignal<T>();
  const [pinned, setPinned] = createSignal<T>();

  function dismiss(event: KeyboardEvent) {
    if (event.key !== "Escape") return;
    setPreview(undefined);
    setPinned(undefined);
  }

  document.addEventListener("keydown", dismiss);
  onCleanup(() => document.removeEventListener("keydown", dismiss));

  return function popup(item: T) {
    const visible = () => (preview() ?? pinned()) === item;
    const handlers: JSX.ButtonHTMLAttributes<HTMLButtonElement> = {
      onClick(event) {
        event.currentTarget.focus({ preventScroll: true });
        setPreview(undefined);
        setPinned(previous => previous === item ? undefined : item);
      },
      onPointerEnter(event) {
        if (event.pointerType !== "touch" && !event.currentTarget.disabled) setPreview(() => item);
      },
      onPointerLeave() {
        if (preview() === item) setPreview(undefined);
      },
      onFocus() {
        setPreview(() => item);
      },
      onBlur() {
        if (preview() === item) setPreview(undefined);
        if (pinned() === item) setPinned(undefined);
      },
    };
    return { visible, handlers };
  };
}
