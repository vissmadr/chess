import { createEffect, createMemo, createSignal, For, Index, on, onCleanup, onMount } from "solid-js";

import { boardPointAt, createDrawLoop, drawBoard, orient, squareAt, squareCenter } from "./board-canvas";
import type { BoardPoint } from "./board-canvas";
import type { BoardConfig } from "./board-config";
import { boardSize, pieceAt, promotionPiece, promotions, squareName } from "../rules/index.ts";
import type { BoardSquares, Game, Move, Piece, Promotion } from "../rules/index.ts";
import { describe } from "./piece-art";
import styles from "./Board.module.css";

const directions: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -boardSize,
  ArrowDown: boardSize,
};
type MoveAnimation = { from: BoardPoint; to: number; piece: Piece; startedAt: number };
type PendingPromotion = { from: number; to: number; start: BoardPoint };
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

function easeOutRemaining(time: number, startedAt: number, duration: number) {
  if (duration === 0) return 0;
  const progress = Math.min(1, Math.max(0, (time - startedAt) / duration));
  return (1 - progress) ** 3;
}

const ranks = Array.from({ length: boardSize }, (_, index) => index);

export function Board(props: {
  config: BoardConfig;
  game: Game;
  flipped: boolean;
  disabled: boolean;
  preview: Move | undefined;
  onMove: (move: Move) => boolean;
  editor: { squares: BoardSquares; place: (index: number) => void } | undefined;
}) {
  const squares = () => props.editor?.squares ?? props.game.position.squares;
  const [pending, setPending] = createSignal<PendingPromotion | null>(null);
  let promotionDialog!: HTMLDialogElement;
  const [selection, setSelection] = createSignal<number | null>(null);
  const [focusIndex, setFocusIndex] = createSignal(0);
  const moveSources = createMemo(() => new Set(props.game.moves.map((move) => move.from)));
  const moveHints = createMemo(() => {
    const index = selection();
    if (index === null) return null;
    const squares = new Map<number, boolean>();
    for (const move of props.game.moves) {
      if (move.from === index) squares.set(move.to, move.capture !== undefined);
    }
    return { squares, startedAt: performance.now() };
  });
  const buttons: HTMLButtonElement[] = [];
  let frame!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let inputLayer!: HTMLDivElement;
  let canvasWidth = 0;
  let reducedMotion: MediaQueryList | undefined;
  let pointer: PointerPress | null = null;
  let pickupTimer: number | null = null;
  let animations: MoveAnimation[] = [];
  let capture: { piece: Piece; square: number; impactAt: number } | null = null;
  let dropStart: BoardPoint | null = null;

  function canPickUp(index: number) {
    return !props.editor && !props.disabled && !pending() && moveSources().has(index);
  }

  function center(index: number) {
    return squareCenter(orient(index, props.flipped));
  }

  function targetSquare(point: BoardPoint) {
    const screen = squareAt(point);
    return screen === null ? null : orient(screen, props.flipped);
  }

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

  function animateMove(animation: MoveAnimation, time: number) {
    const remaining = reducedMotion?.matches
      ? 0
      : easeOutRemaining(time, animation.startedAt, props.config.animation.moveDurationMs);
    if (remaining === 0) return null;

    const { piece, from, to } = animation;
    const destination = center(to);
    const position = {
      x: destination.x + (from.x - destination.x) * remaining,
      y: destination.y + (from.y - destination.y) * remaining,
    };
    return { piece, position, hiddenSquare: to };
  }

  function animateCapture(time: number) {
    if (!capture) return null;
    const duration = props.config.animation.captureDurationMs;
    if (reducedMotion?.matches || duration === 0 || time >= capture.impactAt + duration) {
      capture = null;
      return null;
    }
    const progress = (time - capture.impactAt) / duration;
    return { piece: capture.piece, square: capture.square, progress };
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
    const movingPieces = animations.map((animation) => animateMove(animation, time)).filter((move) => move !== null);
    if (!movingPieces.length) animations = [];
    if (target && held?.piece) {
      movingPieces.push({ piece: held.piece, position: pickupPosition ?? target, hiddenSquare: held.from });
    }
    const hints = moveHints();
    const hintOpacity = hints && !reducedMotion?.matches
      ? 1 - easeOutRemaining(time, hints.startedAt, props.config.animation.hintFadeDurationMs)
      : 1;
    const impact = animateCapture(time);
    const shake = (impact?.progress ?? 0) * 2;
    if (shake > 0 && shake < 1) {
      const amplitude = Math.min(2.5, canvasWidth / 240) * (1 - shake);
      const x = amplitude * Math.sin(4 * Math.PI * shake);
      const y = amplitude * Math.sin(5 * Math.PI * shake);
      frame.style.translate = `${x}px ${y}px`;
    } else if (frame.style.translate) {
      frame.style.translate = "";
    }
    drawBoard(canvas, squares(), props.config.appearance, {
      flipped: props.flipped,
      preview: props.preview,
      lastMove: props.editor ? null : props.game.lastMove,
      checkedKing: props.editor ? null : props.game.checkedKing,
      selected: selection(),
      moveHints: hints?.squares ?? null,
      hintOpacity,
      dropTarget: target ? targetSquare(target) : null,
      movingPieces,
      impact,
    });
    return hintOpacity < 1 || pickupPosition !== null || animations.length > 0 || impact !== null;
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

  createEffect(on([selection, squares, () => props.config.appearance, () => props.preview], requestDraw));
  createEffect(on([() => props.game, () => props.flipped, () => props.disabled, () => !!props.editor] as const, ([game, flipped], before) => {
    clearPointer();
    setSelection(null);
    setPending(null);
    promotionDialog.close();
    animations = [];
    const move = game.lastMove;
    if (before && game.previous === before[0] && flipped === before[1] && move) {
      const startedAt = performance.now();
      const piece = pieceAt(game.position.squares, move.to);
      if (!piece) throw new Error("Missing moved piece at its destination.");
      const from = dropStart ?? center(move.from);
      animations.push({ piece, from, to: move.to, startedAt });
      if (move.capture !== undefined) {
        const victim = pieceAt(before[0].position.squares, move.capture);
        if (!victim) throw new Error("Missing captured piece.");
        const to = center(move.to);
        const distance = Math.hypot(to.x - from.x, to.y - from.y);
        // Invert the cubic ease-out to start breaking at half a square from arrival.
        const approach = distance > 0.5 ? 1 - Math.cbrt(0.5 / distance) : 0;
        const impactAt = startedAt + approach * props.config.animation.moveDurationMs;
        capture = { piece: victim, square: move.capture, impactAt };
      }
      if (move.castle) {
        const { rook, through } = move.castle;
        const piece = pieceAt(game.position.squares, through);
        if (!piece) throw new Error("Missing rook at its castling destination.");
        animations.push({ piece, from: center(rook), to: through, startedAt });
      }
    } else {
      capture = null;
    }
    dropStart = null;
    requestDraw();
  }));
  onCleanup(() => {
    cancelPickupTimer();
    cancelDraw();
  });

  function placePiece(from: number, to: number, start = center(from)) {
    const move = props.game.moves.find((move) => move.from === from && move.to === to);
    if (props.disabled) return;
    if (!move) {
      setSelection(null);
      return;
    }
    if (move.promotion) {
      setPending({ from, to, start });
      promotionDialog.showModal();
      return;
    }
    submitMove({ from, to }, start);
  }

  function submitMove(move: Move, start: BoardPoint) {
    dropStart = start;
    if (props.onMove(move)) return;
    dropStart = null;
    setSelection(null);
    setPending(null);
    promotionDialog.close();
  }

  function promote(promotion: Promotion) {
    const move = pending();
    if (!move || props.disabled) return;
    const { from, to, start } = move;
    submitMove({ from, to, promotion }, start);
  }

  function activateSquare(index: number, active = selection()) {
    if (props.disabled || pending()) return;
    if (props.editor) return props.editor.place(index);
    if (active === index) setSelection(null);
    else if (canPickUp(index)) setSelection(index);
    else if (active !== null) placePiece(active, index);
  }

  function cancelPickupTimer() {
    if (pickupTimer === null) return;
    window.clearTimeout(pickupTimer);
    pickupTimer = null;
  }

  function grabPiece(press: PointerPress) {
    cancelPickupTimer();
    const origin = center(press.from);
    const position = boardPointAt(canvas, press.clientX, press.clientY);
    press.pickup = {
      offset: { x: origin.x - position.x, y: origin.y - position.y },
      startedAt: performance.now(),
    };
    animations = [];
    inputLayer.setAttribute("data-holding", "");
    requestDraw();
  }

  function startPointer(event: PointerEvent) {
    if (props.disabled || pending() || pointer || !event.isPrimary || event.button !== 0) return;
    const { clientX, clientY, pointerId } = event;
    const position = boardPointAt(canvas, clientX, clientY);
    const from = targetSquare(position);
    if (from === null) return;
    const previousSelection = selection();
    const piece = canPickUp(from) ? pieceAt(props.game.position.squares, from) : null;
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
    const destination = targetSquare(position);
    clearPointer();

    const dragged = press.hasDragged || passedDragThreshold(event, press)
      || (press.pickup !== null && destination !== press.from);
    if (destination === press.from && !dragged) {
      buttons[orient(press.from, props.flipped)]?.focus({ preventScroll: true });
      activateSquare(press.from, press.previousSelection);
    } else if (destination !== null && press.piece && moveHints()?.squares.has(destination)) {
      buttons[orient(destination, props.flipped)]?.focus({ preventScroll: true });
      const start = press.pickup
        ? animatePickup(press, position, performance.now()) ?? position
        : center(press.from);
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
    <div ref={frame} class={styles.frame}>
      <canvas ref={canvas} aria-hidden="true" />
      <div
        ref={inputLayer}
        class={styles.board}
        role="grid"
        aria-label="Chessboard"
        aria-disabled={props.disabled}
        style={{ "--board-size": boardSize }}
        onPointerDown={startPointer}
        onPointerMove={movePointer}
        onPointerUp={finishPointer}
        onPointerCancel={cancelPointer}
        onLostPointerCapture={cancelPointer}
      >
        <Index each={ranks}>
          {(_, row) => (
            <div class={styles.rank} role="row">
              <Index each={ranks}>
                {(_, column) => {
                  const screen = row * boardSize + column;
                  const index = () => orient(screen, props.flipped);
                  const piece = () => pieceAt(squares(), index());
                  const hint = () => moveHints()?.squares.get(index());
                  const label = () => {
                    let text = squareName(index()) + ", " + describe(piece());
                    if (!props.editor && index() === props.game.checkedKing) text += ", in check";
                    const destination = hint();
                    if (destination !== undefined) text += destination ? ", legal capture" : ", legal move";
                    return text;
                  };
                  return (
                    <div role="gridcell">
                      <button
                        ref={(button) => { buttons[screen] = button; }}
                        type="button"
                        aria-label={label()}
                        aria-pressed={selection() === index()}
                        data-destination={!!props.editor || hint() !== undefined}
                        data-drag-source={canPickUp(index())}
                        tabIndex={focusIndex() === screen ? 0 : -1}
                        onFocus={() => setFocusIndex(screen)}
                        onKeyDown={(event) => navigate(event, screen)}
                        onClick={(event) => {
                          // Pointer activation uses pointerup for fractional coordinates and drag handling.
                          if (event.detail === 0 && !pointer) activateSquare(index());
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
      <dialog ref={promotionDialog} class={styles.promotion} aria-label="Promote pawn" onCancel={() => setPending(null)}>
        <strong>Promote pawn</strong>
        <For each={promotions}>
          {(promotion) => (
            <button type="button" onClick={() => promote(promotion)}>
              {describe(promotionPiece(props.game.position.turn, promotion))}
            </button>
          )}
        </For>
        <button type="button" onClick={() => {
          promotionDialog.close();
          setPending(null);
        }}>Cancel</button>
      </dialog>
    </div>
  );
}
