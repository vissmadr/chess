import { createEffect, createSignal, Index, on, onCleanup, onMount } from "solid-js";

import { boardPointAt, createDrawLoop, drawBoard, squareAt, squareCenter } from "./board-canvas";
import type { BoardPoint } from "./board-canvas";
import { boardSize, files, pieceAt } from "./board-position";
import type { BoardSquares, Piece } from "./board-position";
import { describe } from "./piece-art";
import styles from "./Board.module.css";

const directions: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -boardSize,
  ArrowDown: boardSize,
};
const selectionDurationMs = 120;
const moveDurationMs = 150;
const dragThresholdPx = 5;

type Selection = { index: number; startedAt: number };
type MoveAnimation = { from: BoardPoint; to: number; piece: Piece; startedAt: number };
type PointerPress = {
  id: number;
  from: number;
  piece: Piece | null;
  clientX: number;
  clientY: number;
  position: BoardPoint | null;
};

function progressAt(time: number, startedAt: number, duration: number) {
  return Math.min(1, Math.max(0, (time - startedAt) / duration));
}

export function Board(props: { squares: BoardSquares; onMove: (from: number, to: number) => void }) {
  const [selection, setSelection] = createSignal<Selection | null>(null);
  const [focusIndex, setFocusIndex] = createSignal(0);
  const buttons: HTMLButtonElement[] = [];
  let canvas!: HTMLCanvasElement;
  let inputLayer!: HTMLDivElement;
  let canvasWidth = 0;
  let reducedMotion: MediaQueryList | undefined;
  let pointer: PointerPress | null = null;
  let animation: MoveAnimation | null = null;

  function animateMove(time: number) {
    if (!animation) return null;
    const progress = reducedMotion?.matches ? 1 : progressAt(time, animation.startedAt, moveDurationMs);
    if (progress === 1) {
      animation = null;
      return null;
    }

    const { piece, from, to } = animation;
    const destination = squareCenter(to);
    const eased = 1 - (1 - progress) ** 3;
    const position = {
      x: from.x + (destination.x - from.x) * eased,
      y: from.y + (destination.y - from.y) * eased,
    };
    return { piece, position, hiddenSquare: to };
  }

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
    const selectionProgress = active && !reducedMotion?.matches
      ? progressAt(time, active.startedAt, selectionDurationMs)
      : 1;
    const drag = pointer?.piece && pointer.position
      ? { piece: pointer.piece, position: pointer.position, hiddenSquare: pointer.from }
      : null;
    drawBoard(canvas, props.squares, {
      selected: drag?.hiddenSquare ?? active?.index ?? null,
      selectionOpacity: drag ? 1 : 1 - 0.45 * (1 - selectionProgress) ** 2,
      dropTarget: drag ? squareAt(drag.position) : null,
      movingPiece: drag ?? animateMove(time),
    });
    return (!drag && selectionProgress < 1) || animation !== null;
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

  function placePiece(from: number, to: number, start = squareCenter(from)) {
    const piece = pieceAt(props.squares, from);
    if (!piece || from === to) return;
    const destination = squareCenter(to);
    const needsAnimation = !reducedMotion?.matches && (start.x !== destination.x || start.y !== destination.y);
    animation = needsAnimation ? { piece, from: start, to, startedAt: performance.now() } : null;
    setSelection(null);
    props.onMove(from, to);
    requestDraw();
  }

  function activateSquare(index: number) {
    const active = selection();
    if (active) {
      if (active.index === index) setSelection(null);
      else placePiece(active.index, index);
    } else if (pieceAt(props.squares, index)) {
      setSelection({ index, startedAt: performance.now() });
    }
  }

  function startPointer(event: PointerEvent) {
    if (pointer || !event.isPrimary || event.button !== 0) return;
    const { clientX, clientY, pointerId } = event;
    const from = squareAt(boardPointAt(canvas, clientX, clientY));
    if (from === null) return;
    inputLayer.setPointerCapture(pointerId);
    pointer = { id: pointerId, from, piece: pieceAt(props.squares, from), clientX, clientY, position: null };
  }

  function passedDragThreshold(event: PointerEvent, press: PointerPress) {
    return Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) >= dragThresholdPx;
  }

  function movePointer(event: PointerEvent) {
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!pointer.position && !passedDragThreshold(event, pointer)) return;
    if (!pointer.piece && pointer.position) return;

    pointer.position = boardPointAt(canvas, event.clientX, event.clientY);
    if (pointer.piece) {
      animation = null;
      requestDraw();
    }
  }

  function clearPointer() {
    if (!pointer) return;
    const { id, position, piece } = pointer;
    pointer = null;
    if (inputLayer.hasPointerCapture(id)) inputLayer.releasePointerCapture(id);
    if (position && piece) requestDraw();
  }

  function cancelPointer(event: PointerEvent) {
    if (pointer?.id === event.pointerId) clearPointer();
  }

  function finishPointer(event: PointerEvent) {
    const press = pointer;
    if (!press || press.id !== event.pointerId) return;
    const moved = press.position !== null || passedDragThreshold(event, press);
    const position = boardPointAt(canvas, event.clientX, event.clientY);
    const destination = squareAt(position);
    clearPointer();
    if (destination === null) return;

    if (!moved) {
      buttons[destination]?.focus({ preventScroll: true });
      activateSquare(destination);
    } else if (press.piece && destination !== press.from) {
      buttons[destination]?.focus({ preventScroll: true });
      placePiece(press.from, destination, position);
    }
  }

  function navigate(event: KeyboardEvent, index: number) {
    if (event.key === "Escape") {
      clearPointer();
      setSelection(null);
    }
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
        ref={inputLayer}
        class={styles.board}
        role="grid"
        aria-label="Chessboard"
        style={{ "--board-size": boardSize }}
        onPointerDown={startPointer}
        onPointerMove={movePointer}
        onPointerUp={finishPointer}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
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
                        data-occupied={piece() !== null}
                        tabIndex={focusIndex() === index ? 0 : -1}
                        onFocus={() => setFocusIndex(index)}
                        onKeyDown={(event) => navigate(event, index)}
                        onClick={(event) => {
                          // Pointer activation uses pointerup for fractional coordinates and drag handling.
                          if (event.detail === 0 && !pointer) activateSquare(index);
                        }}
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
