import { createEffect, createMemo, createSignal, Index, on, onCleanup, onMount } from "solid-js";

import { boardPointAt, createDrawLoop, drawBoard, squareAt, squareCenter } from "./board-canvas";
import type { BoardPoint } from "./board-canvas";
import type { BoardConfig } from "./board-config";
import { boardSize, files, neighboringSquares, pieceAt } from "./board-position";
import type { BoardSquares, Piece } from "./board-position";
import { describe } from "./piece-art";
import styles from "./Board.module.css";

const directions: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -boardSize,
  ArrowDown: boardSize,
};
type MoveAnimation = { from: BoardPoint; to: number; piece: Piece; startedAt: number };
type Pickup = { offset: BoardPoint; startedAt: number };
type PointerPress = {
  id: number;
  from: number;
  piece: Piece | null;
  previousSelection: number | null;
  startX: number;
  startY: number;
  clientX: number;
  clientY: number;
  hasDragged: boolean;
  pickup: Pickup | null;
};

function canPickUp(index: number, selected: number | null) {
  return selected === null || selected === index;
}

function easeOutRemaining(time: number, startedAt: number, duration: number) {
  if (duration === 0) return 0;
  const progress = Math.min(1, Math.max(0, (time - startedAt) / duration));
  return (1 - progress) ** 3;
}

export function Board(props: { config: BoardConfig; squares: BoardSquares; onMove: (from: number, to: number) => void }) {
  const [selection, setSelection] = createSignal<number | null>(null);
  const [focusIndex, setFocusIndex] = createSignal(0);
  const moveHints = createMemo(() => {
    const index = selection();
    return index === null ? null : { squares: neighboringSquares(index), startedAt: performance.now() };
  });
  const buttons: HTMLButtonElement[] = [];
  let canvas!: HTMLCanvasElement;
  let inputLayer!: HTMLDivElement;
  let canvasWidth = 0;
  let reducedMotion: MediaQueryList | undefined;
  let pointer: PointerPress | null = null;
  let pickupTimer: number | null = null;
  let animation: MoveAnimation | null = null;

  function animatePickup(press: PointerPress, target: BoardPoint, time: number) {
    if (!press.pickup || reducedMotion?.matches) return null;
    const { offset, startedAt } = press.pickup;
    if (offset.x === 0 && offset.y === 0) return null;
    const remaining = easeOutRemaining(time, startedAt, props.config.animation.pickupDurationMs);
    if (remaining === 0) return null;
    return {
      x: target.x + offset.x * remaining,
      y: target.y + offset.y * remaining,
    };
  }

  function animateMove(time: number) {
    if (!animation) return null;
    const remaining = reducedMotion?.matches
      ? 0
      : easeOutRemaining(time, animation.startedAt, props.config.animation.moveDurationMs);
    if (remaining === 0) {
      animation = null;
      return null;
    }

    const { piece, from, to } = animation;
    const destination = squareCenter(to);
    const position = {
      x: destination.x + (from.x - destination.x) * remaining,
      y: destination.y + (from.y - destination.y) * remaining,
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

    const held = pointer?.pickup ? pointer : null;
    const target = held
      ? boardPointAt(canvas, held.clientX, held.clientY)
      : null;
    const pickupPosition = target && held ? animatePickup(held, target, time) : null;
    const movingPiece = target && held?.piece
      ? { piece: held.piece, position: pickupPosition ?? target, hiddenSquare: held.from }
      : animateMove(time);
    const hints = moveHints();
    const hintOpacity = hints && !reducedMotion?.matches
      ? 1 - easeOutRemaining(time, hints.startedAt, props.config.animation.hintFadeDurationMs)
      : 1;
    drawBoard(canvas, props.squares, props.config.appearance, {
      selected: selection(),
      moveHints: hints?.squares ?? null,
      hintOpacity,
      dropTarget: target ? squareAt(target) : null,
      movingPiece,
    });
    return hintOpacity < 1 || pickupPosition !== null || animation !== null;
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

    function updateHeldPiece() {
      if (pointer?.pickup) requestDraw();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("scroll", updateHeldPiece, { capture: true, passive: true });
    watchResolution();
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener("scroll", updateHeldPiece, true);
      resolution?.removeEventListener("change", watchResolution);
    });
  });

  createEffect(on([() => props.squares, selection], requestDraw));
  onCleanup(() => {
    cancelPickupTimer();
    cancelDraw();
  });

  function placePiece(from: number, to: number, start = squareCenter(from)) {
    const piece = pieceAt(props.squares, from);
    if (!piece || from === to) return;
    const destination = squareCenter(to);
    const needsAnimation = !reducedMotion?.matches && props.config.animation.moveDurationMs > 0
      && (start.x !== destination.x || start.y !== destination.y);
    animation = needsAnimation ? { piece, from: start, to, startedAt: performance.now() } : null;
    setSelection(null);
    props.onMove(from, to);
    requestDraw();
  }

  function activateSquare(index: number, active = selection()) {
    if (active !== null) {
      if (active === index) setSelection(null);
      else placePiece(active, index);
    } else if (pieceAt(props.squares, index)) {
      setSelection(index);
    }
  }

  function cancelPickupTimer() {
    if (pickupTimer === null) return;
    window.clearTimeout(pickupTimer);
    pickupTimer = null;
  }

  function grabPiece(press: PointerPress) {
    cancelPickupTimer();
    const center = squareCenter(press.from);
    const position = boardPointAt(canvas, press.clientX, press.clientY);
    press.pickup = {
      offset: { x: center.x - position.x, y: center.y - position.y },
      startedAt: performance.now(),
    };
    animation = null;
    inputLayer.setAttribute("data-holding", "");
    requestDraw();
  }

  function startPointer(event: PointerEvent) {
    if (pointer || !event.isPrimary || event.button !== 0) return;
    const { clientX, clientY, pointerId } = event;
    const position = boardPointAt(canvas, clientX, clientY);
    const from = squareAt(position);
    if (from === null) return;
    const previousSelection = selection();
    const piece = canPickUp(from, previousSelection) ? pieceAt(props.squares, from) : null;
    inputLayer.setPointerCapture(pointerId);
    const press: PointerPress = {
      id: pointerId,
      from,
      piece,
      previousSelection,
      startX: clientX,
      startY: clientY,
      clientX,
      clientY,
      hasDragged: false,
      pickup: null,
    };
    pointer = press;
    if (!piece) return;

    setSelection(from);
    const { pickupDelayMs } = props.config.input;
    if (pickupDelayMs === 0) {
      grabPiece(press);
      return;
    }
    pickupTimer = window.setTimeout(() => {
      if (pointer === press) grabPiece(press);
    }, pickupDelayMs);
  }

  function passedDragThreshold(event: PointerEvent, press: PointerPress) {
    const distance = Math.hypot(event.clientX - press.startX, event.clientY - press.startY);
    return distance > 0 && distance >= props.config.input.dragThresholdPx;
  }

  function movePointer(event: PointerEvent) {
    if (!pointer || pointer.id !== event.pointerId) return;
    pointer.hasDragged ||= passedDragThreshold(event, pointer);
    if (!pointer.piece) return;
    pointer.clientX = event.clientX;
    pointer.clientY = event.clientY;
    if (pointer.pickup) requestDraw();
    else if (pointer.hasDragged) grabPiece(pointer);
  }

  function clearPointer() {
    if (!pointer) return;
    const { id, pickup } = pointer;
    pointer = null;
    cancelPickupTimer();
    if (inputLayer.hasPointerCapture(id)) inputLayer.releasePointerCapture(id);
    if (pickup) {
      inputLayer.removeAttribute("data-holding");
      requestDraw();
    }
  }

  function cancelPointer(event: PointerEvent) {
    const press = pointer;
    if (!press || press.id !== event.pointerId) return;
    clearPointer();
    setSelection(press.previousSelection);
  }

  function finishPointer(event: PointerEvent) {
    const press = pointer;
    if (!press || press.id !== event.pointerId) return;
    const position = boardPointAt(canvas, event.clientX, event.clientY);
    const destination = squareAt(position);
    clearPointer();

    const dragged = press.hasDragged || passedDragThreshold(event, press)
      || (press.pickup !== null && destination !== press.from);
    if (destination !== null && !dragged) {
      buttons[press.from]?.focus({ preventScroll: true });
      activateSquare(press.from, press.previousSelection);
    } else if (destination !== null && press.piece && destination !== press.from) {
      buttons[destination]?.focus({ preventScroll: true });
      const start = press.pickup
        ? animatePickup(press, position, performance.now()) ?? position
        : squareCenter(press.from);
      placePiece(press.from, destination, start);
    } else {
      setSelection(press.previousSelection);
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
                        aria-pressed={selection() === index}
                        data-occupied={piece() !== null}
                        data-drag-source={piece() !== null && canPickUp(index, selection())}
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
