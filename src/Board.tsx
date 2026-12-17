import { createEffect, createSignal, Index, on, onCleanup, onMount } from "solid-js";

import { createDrawLoop, drawBoard, squareAt } from "./board-canvas";
import { boardSize, files } from "./board-position";
import type { BoardSquares } from "./board-position";
import { describe } from "./piece-art";
import styles from "./Board.module.css";

const directions: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -boardSize,
  ArrowDown: boardSize,
};
const selectionDurationMs = 120;

type Selection = { index: number; startedAt: number };

export function Board(props: { squares: BoardSquares }) {
  const [selection, setSelection] = createSignal<Selection | null>(null);
  const [focusIndex, setFocusIndex] = createSignal(0);
  const buttons: HTMLButtonElement[] = [];
  let canvas!: HTMLCanvasElement;
  let canvasWidth = 0;
  let reducedMotion: MediaQueryList | undefined;
  let releasedSquare: number | null | undefined;

  const { requestDraw, cancelDraw } = createDrawLoop((time) => {
    const devicePixels = canvasWidth * window.devicePixelRatio;
    // Whole device pixels per square keep the painted edges crisp.
    const pixels = Math.round(devicePixels / boardSize) * boardSize;
    if (!pixels) return false;
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }

    const active = selection();
    const progress = active && !reducedMotion?.matches
      ? Math.min(1, Math.max(0, (time - active.startedAt) / selectionDurationMs))
      : 1;
    const opacity = 1 - 0.45 * (1 - progress) ** 2;
    drawBoard(canvas, props.squares, active?.index ?? null, opacity);
    return progress < 1;
  });

  onMount(() => {
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let resolution: MediaQueryList | undefined;

    function resize() {
      canvasWidth = canvas.getBoundingClientRect().width;
      requestDraw();
    }

    function watchResolution() {
      resolution?.removeEventListener("change", watchResolution);
      resolution = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      resolution.addEventListener("change", watchResolution);
      resize();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    watchResolution();
    onCleanup(() => {
      observer.disconnect();
      resolution?.removeEventListener("change", watchResolution);
    });
  });

  createEffect(on([() => props.squares, selection], requestDraw));
  onCleanup(cancelDraw);

  function recordRelease(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    // Click coordinates can lose the fractional position at a square boundary.
    releasedSquare = squareAt(canvas, event.clientX, event.clientY);
  }

  function clearRelease() {
    releasedSquare = undefined;
  }

  function selectSquare(event: MouseEvent, buttonIndex: number) {
    let index: number | null = buttonIndex;
    // Keyboard and assistive activations use the button's square.
    if (event.detail !== 0) {
      index = releasedSquare === undefined ? squareAt(canvas, event.clientX, event.clientY) : releasedSquare;
    }
    clearRelease();
    if (index === null) return;
    if (index !== buttonIndex) buttons[index]?.focus({ preventScroll: true });
    setSelection((previous) => previous?.index === index ? null : { index, startedAt: performance.now() });
  }

  function navigate(event: KeyboardEvent, index: number) {
    if (event.key === "Escape") setSelection(null);
    const step = directions[event.key];
    if (!step) return;
    event.preventDefault();
    const next = index + step;
    if (Math.abs(step) === 1 && Math.floor(next / boardSize) !== Math.floor(index / boardSize)) return;
    buttons[next]?.focus();
  }

  return (
    <div class={styles.frame}>
      <canvas ref={canvas} aria-hidden="true" />
      <div
        class={styles.board}
        role="grid"
        aria-label="Chessboard"
        style={{ "--board-size": boardSize }}
        onPointerDown={clearRelease}
        onPointerUp={recordRelease}
        onPointerCancel={clearRelease}
      >
        <Index each={props.squares}>
          {(rank, row) => (
            <div class={styles.rank} role="row">
              <Index each={rank()}>
                {(piece, column) => {
                  const index = row * boardSize + column;
                  const square = files.charAt(column) + (boardSize - row);
                  return (
                    <div role="gridcell">
                      <button
                        ref={(button) => { buttons[index] = button; }}
                        type="button"
                        aria-label={`${square}, ${describe(piece())}`}
                        aria-pressed={selection()?.index === index}
                        tabIndex={focusIndex() === index ? 0 : -1}
                        onFocus={() => setFocusIndex(index)}
                        onKeyDown={(event) => navigate(event, index)}
                        onClick={(event) => selectSquare(event, index)}
                      />
                    </div>
                  );
                }}
              </Index>
            </div>
          )}
        </Index>
      </div>
    </div>
  );
}
