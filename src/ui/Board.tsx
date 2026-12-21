import { createEffect, createMemo, createSignal, For, Index, on, onCleanup, onMount, Show } from "solid-js";

import type { OpeningHint } from "../openings/training.ts";
import { boardPointAt, createDrawLoop, drawBoard, orient, squareAt, squareCenter } from "./board-canvas";
import type { BoardPoint, CoordinateMode } from "./board-canvas";
import type { BoardConfig } from "./board-config";
import type { CoordinateAnswer, TrainingMode } from "./coordinate-training";
import { boardSize, pieceAt, promotionPiece, squareName } from "../rules/index.ts";
import type { BoardSquares, Game, LegalMove, Move, Piece, Promotion } from "../rules/index.ts";
import { Icon, PieceIcon } from "./Icon";
import type { PromotionInput } from "./MoveInput";
import { describe } from "./piece-art";
import { createPieceTransitions, easeOutRemaining } from "./piece-transitions";
import type { Drop } from "./piece-transitions";
import styles from "./Board.module.css";

const directions: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -boardSize,
  ArrowDown: boardSize,
};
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

const ranks = Array.from({ length: boardSize }, (_, index) => index);
const promotionChoices: readonly [Promotion, string][] = [
  ["q", "Queen"], ["n", "Knight"], ["r", "Rook"], ["b", "Bishop"],
];

export function Board(props: {
  config: BoardConfig;
  game: Game;
  flipped: boolean;
  coordinates: CoordinateMode;
  disabled: boolean;
  preview: Move | undefined;
  openingHint: OpeningHint | undefined;
  feedback: "success" | "failure" | undefined;
  promotion: PromotionInput;
  onMove: (move: Move) => boolean;
  training: {
    mode: TrainingMode;
    showPieces: boolean;
    target: { label: string } | undefined;
    feedback: CoordinateAnswer | undefined;
    answer: (index: number) => void;
  } | undefined;
  editor: {
    squares: BoardSquares;
    tool: Piece | null;
    place: (index: number) => void;
    move: (from: number, to: number) => void;
  } | undefined;
}) {
  const squares = () => props.editor?.squares ?? props.game.position.squares;
  const training = createMemo(() => !!props.training);
  const hidePieces = createMemo(() => props.training?.showPieces === false);
  const inPlayMode = () => !props.editor && !training();
  const transitions = createPieceTransitions(center, () => props.config.animation);
  const pending = props.promotion.pending;
  let queen!: HTMLButtonElement;
  const [selection, setSelection] = createSignal<number | null>(null);
  const [focusIndex, setFocusIndex] = createSignal(0);
  const moveSources = createMemo(() => new Set(props.game.moves.map((move) => move.from)));
  const moveHints = createMemo(() => {
    const index = selection();
    if (index === null) return null;
    const destinations = new Map<number, LegalMove>();
    for (const move of props.game.moves) {
      if (move.from === index) destinations.set(move.to, move);
    }
    return { destinations, startedAt: performance.now() };
  });
  const buttons: HTMLButtonElement[] = [];
  let frame!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let inputLayer!: HTMLDivElement;
  let canvasWidth = 0;
  let reducedMotion: MediaQueryList | undefined;
  let pointer: PointerPress | null = null;
  let hover: { clientX: number; clientY: number } | null = null;
  let pickupTimer: number | null = null;
  let drop: Drop | null = null;

  function canPickUp(index: number) {
    if (props.disabled || training() || pending()) return false;
    if (props.editor) return !props.editor.tool && !!pieceAt(props.editor.squares, index);
    return moveSources().has(index);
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
    const tool = props.editor?.tool;
    const cursor = held ?? (tool ? hover : null);
    const target = cursor ? boardPointAt(canvas, cursor.clientX, cursor.clientY) : null;
    const dropTarget = target ? targetSquare(target) : null;
    const pickupPosition = target && held ? animatePickup(held, target, time) : null;
    if (reducedMotion?.matches) transitions.reset();
    const { movingPieces, impact, promotion, active } = transitions.frame(time);
    if (target && held?.piece) {
      movingPieces.push({ piece: held.piece, position: pickupPosition ?? target, hiddenSquare: held.from });
    } else if (target && tool && dropTarget !== null) {
      movingPieces.push({ piece: tool, position: target, opacity: 0.6 });
    }
    const pendingPromotion = pending();
    if (pendingPromotion) {
      const piece = pieceAt(squares(), pendingPromotion.from);
      if (piece) movingPieces.push({ piece, position: center(pendingPromotion.to), hiddenSquare: pendingPromotion.from });
    }
    const hints = moveHints();
    const hintOpacity = hints && !reducedMotion?.matches
      ? 1 - easeOutRemaining(time, hints.startedAt, props.config.animation.hintFadeDurationMs)
      : 1;
    const shake = (impact?.progress ?? 0) * 2;
    if (shake > 0 && shake < 1) {
      const amplitude = Math.min(2.5, canvasWidth / 240) * (1 - shake);
      const x = amplitude * Math.sin(4 * Math.PI * shake);
      const y = amplitude * Math.sin(5 * Math.PI * shake);
      frame.style.translate = `${x}px ${y}px`;
    } else if (frame.style.translate) {
      frame.style.translate = "";
    }
    drawBoard(canvas, hidePieces() ? null : squares(), props.config.appearance, {
      flipped: props.flipped,
      coordinates: props.coordinates,
      training: props.training,
      openingHint: props.openingHint,
      preview: pendingPromotion ? undefined : props.preview,
      lastMove: inPlayMode() ? pendingPromotion ?? props.game.lastMove : null,
      checkedKing: inPlayMode() && !pendingPromotion ? props.game.checkedKing : null,
      selected: held?.from ?? selection(),
      moveHints: hints?.destinations ?? null,
      hintOpacity,
      dropTarget,
      movingPieces,
      impact,
      promotion,
    });
    return hintOpacity < 1 || pickupPosition !== null || active;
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

    function updatePointerPosition() {
      if (pointer?.pickup || hover) requestDraw();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    window.addEventListener("scroll", updatePointerPosition, { capture: true, passive: true });
    watchResolution();
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener("scroll", updatePointerPosition, true);
      resolution?.removeEventListener("change", watchResolution);
    });
  });

  createEffect(on([
    selection, () => props.openingHint, () => props.config.appearance,
    () => props.coordinates, () => props.preview, () => props.training,
  ], requestDraw));
  const boardState = () => ({
    game: props.game,
    flipped: props.flipped,
    squares: squares(),
    disabled: props.disabled,
    training: training(),
    tool: props.editor?.tool,
  });
  createEffect(on(boardState, ({ game, flipped, squares: next, tool }, before) => {
    clearPointer();
    if (!tool) hover = null;
    setSelection(null);
    const startedAt = performance.now();
    if (training() || flipped !== before?.flipped) transitions.reset();
    if (before && inPlayMode() && game.previous === before.game && flipped === before.flipped) {
      transitions.play(game, drop?.start, startedAt);
    } else if (before && !training() && before.squares !== next) {
      transitions.change(before.squares, next, drop, startedAt);
    }
    drop = null;
    requestDraw();
  }));
  createEffect(on([pending, () => props.flipped], ([move, flipped], previous) => {
    if (move) {
      clearPointer();
      setSelection(null);
      drop = { ...move, start: center(move.to) };
    } else if (previous?.[0]) {
      const { from, to } = previous[0];
      const canceled = !!pieceAt(squares(), from);
      if (canceled) drop = null;
      if (!props.promotion.inputFocused()) {
        buttons[orient(canceled ? from : to, flipped)]?.focus({ preventScroll: true });
      }
    }
    requestDraw();
  }));
  createEffect(() => {
    if (pending() && !props.promotion.inputFocused()) queen.focus({ preventScroll: true });
  });
  onCleanup(() => {
    cancelPickupTimer();
    cancelDraw();
  });

  function placePiece({ from, to, promotion }: Move, start?: BoardPoint) {
    if (promotion) {
      props.promotion.request({ from, to });
      return;
    }
    drop = { from, to, start: start ?? center(from) };
    if (props.onMove({ from, to })) return;
    drop = null;
    setSelection(null);
    const piece = pieceAt(squares(), from);
    if (!piece) throw new Error("Missing piece on rejected move.");
    transitions.pickup(from);
    transitions.slide(piece, start ?? center(to), from, performance.now());
    requestDraw();
  }

  function activateSquare(index: number, active = selection()) {
    if (props.disabled || pending()) return;
    if (props.training) return props.training.answer(index);
    if (props.editor) return props.editor.place(index);
    if (active === index) setSelection(null);
    else if (canPickUp(index)) setSelection(index);
    else if (active !== null) {
      const move = moveHints()?.destinations.get(index);
      if (move) placePiece(move);
      else setSelection(null);
    }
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
    transitions.pickup(press.from);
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
    const piece = canPickUp(from) ? pieceAt(squares(), from) : null;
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

    if (!props.editor) setSelection(from);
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

  function updateHover(event: PointerEvent) {
    if (!props.editor?.tool || !event.isPrimary || event.pointerType === "touch") return;
    hover = { clientX: event.clientX, clientY: event.clientY };
    requestDraw();
  }

  function clearHover() {
    if (!hover) return;
    hover = null;
    requestDraw();
  }

  function movePointer(event: PointerEvent) {
    updateHover(event);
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

  function returnPiece(press: PointerPress) {
    if (!press.pickup || !press.piece) return;
    const startedAt = performance.now();
    const target = boardPointAt(canvas, press.clientX, press.clientY);
    const from = animatePickup(press, target, startedAt) ?? target;
    transitions.slide(press.piece, from, press.from, startedAt);
    requestDraw();
  }

  function cancelPointer(event: PointerEvent) {
    const press = pointer;
    if (!press || press.id !== event.pointerId) return;
    clearHover();
    returnPiece(press);
    clearPointer();
    setSelection(press.previousSelection);
  }

  function finishPointer(event: PointerEvent) {
    const press = pointer;
    if (!press || press.id !== event.pointerId) return;
    const position = boardPointAt(canvas, event.clientX, event.clientY);
    const destination = targetSquare(position);
    clearPointer();

    const dragged = press.hasDragged || passedDragThreshold(event, press);
    const heldInEditor = props.editor && press.pickup && props.config.input.pickupDelayMs > 0;
    if (destination === press.from && !dragged && !heldInEditor) {
      buttons[orient(press.from, props.flipped)]?.focus({ preventScroll: true });
      activateSquare(press.from, press.previousSelection);
      return;
    }
    const move = destination !== null ? moveHints()?.destinations.get(destination) : undefined;
    if (destination === null || destination === press.from || !press.piece || (!props.editor && !move)) {
      returnPiece(press);
      setSelection(press.previousSelection);
      return;
    }
    buttons[orient(destination, props.flipped)]?.focus({ preventScroll: true });
    const start = press.pickup
      ? animatePickup(press, position, performance.now()) ?? position
      : center(press.from);
    if (props.editor) {
      drop = { from: press.from, to: destination, start };
      props.editor.move(press.from, destination);
    } else if (move) {
      placePiece(move, start);
    }
  }

  function navigate(event: KeyboardEvent, index: number) {
    if (event.key === "Escape") {
      if (pointer) returnPiece(pointer);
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
    <div ref={frame} class={styles.frame} data-feedback={props.feedback}>
      <canvas ref={canvas} aria-hidden="true" />
      <div
        ref={inputLayer}
        class={styles.board}
        role="grid"
        inert={!!pending()}
        aria-label="Chessboard"
        aria-disabled={props.disabled}
        style={{ "--board-size": boardSize }}
        onPointerEnter={updateHover}
        onPointerLeave={clearHover}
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
                  const hint = () => moveHints()?.destinations.get(index());
                  const label = () => {
                    if (hidePieces()) return squareName(index());
                    let text = squareName(index()) + ", " + describe(piece());
                    if (inPlayMode() && index() === props.game.checkedKing) text += ", in check";
                    if (index() === props.openingHint?.from) text += ", move from here";
                    if (index() === props.openingHint?.to) text += ", move here";
                    const destination = hint();
                    if (destination) text += destination.capture !== undefined ? ", legal capture" : ", legal move";
                    return text;
                  };
                  return (
                    <div role="gridcell">
                      <button
                        ref={(button) => { buttons[screen] = button; }}
                        type="button"
                        aria-label={label()}
                        aria-pressed={selection() === index()}
                        data-destination={training() ? !props.disabled : !!props.editor || hint() !== undefined}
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
      <Show when={training()}>
        <div class={styles.prompt} role="status">
          <Show when={props.training?.target} keyed>{target => <span>{target.label}</span>}</Show>
        </div>
      </Show>
      <Show when={pending()}>{move => {
        const destination = () => orient(move().to, props.flipped);
        const choice = () => props.promotion.inputFocused() ? props.promotion.choice() : undefined;
        return (
          <>
            <div class={styles.promotionBackdrop} aria-hidden="true" onClick={props.promotion.cancel} />
            <div class={styles.promotion} role="group" aria-label="Promote pawn"
              data-bottom={destination() >= boardSize}
              style={{ left: (destination() % boardSize) * 100 / boardSize + "%", width: 100 / boardSize + "%" }}>
              <For each={promotionChoices}>{([piece, name]) => (
                <button type="button" aria-label={name} ref={button => { if (piece === "q") queen = button; }}
                  data-highlighted={choice() === piece} onClick={() => props.promotion.choose(piece)}>
                  <PieceIcon piece={promotionPiece(props.game.position.turn, piece)} />
                </button>
              )}</For>
              <button type="button" class={styles.cancel} aria-label="Cancel promotion" data-highlighted={choice() === "cancel"}
                title="Cancel promotion" onClick={props.promotion.cancel}>
                <Icon name="cancel" />
              </button>
            </div>
          </>
        );
      }}</Show>
    </div>
  );
}
