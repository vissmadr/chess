import { createEffect, createMemo, createSignal, Index, on, onCleanup, onMount, Show } from "solid-js";

import type { OpeningHint } from "../../openings/training.ts";
import { createDrawLoop, drawBoard } from "./canvas";
import type { Scene } from "./three/scene";
import type { CoordinateMode } from "./canvas";
import { orient, squareCenter } from "./geometry";
import type { BoardPoint } from "./geometry";
import { createBoardPointer } from "./pointer";
import type { BoardConfig } from "./config";
import type { CoordinateAnswer, TrainingMode } from "../coordinate-training";
import { boardSize, colorOf, pieceAt, squareName } from "../../rules/index.ts";
import type { BoardSquares, Game, LegalMove, Move, Piece } from "../../rules/index.ts";
import type { EvaluatedPosition } from "../evaluation/game-evaluation";
import { MoveGradeIcon } from "../evaluation/MoveGradeIcon";
import { PromotionPicker } from "./PromotionPicker";
import type { PromotionInput } from "../MoveInput";
import { describe, piecePalette } from "./piece-art";
import { createPieceTransitions, easeOutRemaining } from "./piece-transitions";
import type { Drop } from "./piece-transitions";
import styles from "./Board.module.css";

const directions: Record<string, number | undefined> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -boardSize,
  ArrowDown: boardSize,
};

const ranks = Array.from({ length: boardSize }, (_, index) => index);

export function Board(props: {
  config: BoardConfig;
  tilt: number;
  on3DFailure: () => void;
  pieceBrightness: number;
  pieceSize: number;
  game: Game;
  moveGrade: EvaluatedPosition["quality"];
  played: boolean;
  variation: boolean;
  input: "enabled" | "select" | "disabled" | (() => void);
  flipped: boolean;
  coordinates: CoordinateMode;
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
  const disabled = () => props.input === "disabled";
  const palette = createMemo(() => piecePalette(props.pieceBrightness));
  const transitions = createPieceTransitions(center, () => props.config.animation);
  const pending = props.promotion.pending;
  const [selection, setSelection] = createSignal<number | null>(null);
  const [focusIndex, setFocusIndex] = createSignal(0);
  const moveSources = createMemo(() => {
    const sources = new Set<number>();
    if (inPlayMode() && props.input === "enabled") {
      for (const move of props.game.moves) sources.add(move.from);
    }
    return sources;
  });
  const moveHints = createMemo(() => {
    const index = selection();
    if (index === null || !moveSources().has(index)) return null;
    const destinations = new Map<number, LegalMove>();
    for (const move of props.game.moves) {
      if (move.from === index) destinations.set(move.to, move);
    }
    return { destinations, startedAt: performance.now() };
  });
  const buttons: HTMLButtonElement[] = [];
  let frame!: HTMLDivElement;
  let canvas!: HTMLCanvasElement;
  let canvasWidth = 0;
  let reducedMotion: MediaQueryList | undefined;
  let drop: Drop | null = null;

  function pickupPiece(index: number) {
    if (disabled() || typeof props.input === "function" || training() || pending() || props.editor?.tool) return null;
    const piece = pieceAt(squares(), index);
    if (!piece || props.editor) return piece;
    if (colorOf(piece) === props.game.position.turn) return moveSources().has(index) ? piece : null;
    // A click on a legal capture must still play the selected piece.
    return moveHints()?.destinations.has(index) ? null : piece;
  }

  function center(index: number) {
    return squareCenter(orient(index, props.flipped));
  }

  const badge = createMemo(() => {
    const move = props.game.lastMove;
    if (!props.moveGrade || !move || pending()) return;
    return { ...center(move.to), quality: props.moveGrade };
  });

  const [scene, setScene] = createSignal<Scene>();
  const angle = () => props.tilt * Math.PI / 180;
  const { requestDraw, cancelDraw } = createDrawLoop((time) => {
    const devicePixels = canvasWidth * window.devicePixelRatio;
    // Whole device pixels per square keep the painted edges crisp.
    const pixels = Math.round((scene() ? Math.min(devicePixels, 1536) : devicePixels) / boardSize) * boardSize;
    if (!pixels) return false;
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }

    const cursor = pointer.frame(time);
    const tool = props.editor?.tool;
    if (reducedMotion?.matches) transitions.reset();
    const { movingPieces, impact, promotion, active } = transitions.frame(time);
    if (cursor?.piece && cursor.from !== undefined) {
      movingPieces.push({ piece: cursor.piece, position: cursor.position, hiddenSquare: cursor.from });
    } else if (cursor && tool && cursor.target !== null) {
      movingPieces.push({ piece: tool, position: cursor.position, opacity: 0.6 });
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
      palette: palette(),
      pieceScale: props.pieceSize / 100,
      flipped: props.flipped,
      coordinates: props.coordinates,
      training: props.training,
      openingHint: props.openingHint,
      preview: pendingPromotion ? undefined : props.preview,
      lastMove: inPlayMode() ? pendingPromotion ?? props.game.lastMove : null,
      checkedKing: inPlayMode() && !pendingPromotion ? props.game.checkedKing : null,
      selected: cursor?.from ?? selection(),
      moveHints: hints?.destinations ?? null,
      hintOpacity,
      dropTarget: cursor?.target ?? null,
      movingPieces,
      impact,
      promotion,
    }, scene(), angle());
    return hintOpacity < 1 || !!cursor?.moving || active;
  });

  const pointer = createBoardPointer({
    config: props.config,
    canvas: () => canvas,
    flipped: () => props.flipped,
    reducedMotion: () => !!reducedMotion?.matches,
    piece: pickupPiece,
    pickup: transitions.pickup,
    cancel: cancelDrag,
    requestDraw,
  });

  onMount(() => {
    reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let resolution: MediaQueryList | undefined;

    function resize() {
      canvasWidth = frame.getBoundingClientRect().width;
      requestDraw();
    }

    function watchResolution() {
      resolution?.removeEventListener("change", watchResolution);
      resolution = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
      resolution.addEventListener("change", watchResolution);
      resize();
    }

    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    window.addEventListener("scroll", pointer.scroll, { capture: true, passive: true });
    watchResolution();
    onCleanup(() => {
      observer.disconnect();
      window.removeEventListener("scroll", pointer.scroll, true);
      resolution?.removeEventListener("change", watchResolution);
    });
  });

  const use3D = createMemo(() => props.tilt > 0);
  createEffect(on(use3D, enabled => {
    if (!enabled) return;
    const controller = new AbortController();
    const { signal } = controller;
    onCleanup(() => {
      controller.abort();
      scene()?.dispose();
      setScene(undefined);
    });
    import("./three/scene").then(module => module.loadScene(props.on3DFailure, signal)).then(loaded => {
      if (signal.aborted) loaded.dispose();
      else setScene(loaded);
    }).catch(error => {
      if (signal.aborted) return;
      console.error("Could not start 3D board.", error);
      props.on3DFailure();
    });
  }));

  createEffect(on([
    scene, angle, selection, palette, () => props.pieceSize, () => props.openingHint, () => props.config.appearance,
    () => props.coordinates, () => props.preview, () => props.training,
  ], requestDraw));
  const boardState = () => ({
    game: props.game,
    variation: props.variation,
    flipped: props.flipped,
    squares: squares(),
    input: props.input,
    training: training(),
    tool: props.editor?.tool,
  });
  createEffect(on(boardState, ({ game, flipped, squares: next, tool }, before) => {
    const forward = before && inPlayMode() && game.previous === before.game && flipped === before.flipped;
    const selected = selection();
    if (forward && props.played && selected !== null && moveSources().has(selected)) {
      pointer.keepSource(selected);
    } else {
      pointer.clear();
      setSelection(null);
    }
    if (!tool) pointer.clearHover();
    const startedAt = performance.now();
    if (training() || flipped !== before?.flipped) transitions.reset();
    if (forward) {
      transitions.play(game, drop?.start, startedAt);
    } else if (before && !training() && before.squares !== next) {
      transitions.change(before.squares, next, drop, startedAt);
    }
    drop = null;
    requestDraw();
  }));
  createEffect(on([pending, () => props.flipped], ([move, flipped], previous) => {
    if (move) {
      pointer.clear();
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
  onCleanup(() => {
    clearCancelMenu();
    pointer.clear();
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
    if (disabled() || pending()) return;
    if (typeof props.input === "function") return props.input();
    if (props.training) return props.training.answer(index);
    if (props.editor) return props.editor.place(index);
    if (active === index) setSelection(null);
    else if (pickupPiece(index)) setSelection(index);
    else if (active !== null) {
      const move = moveHints()?.destinations.get(index);
      if (move) placePiece(move);
      else setSelection(null);
    }
  }

  function startPointer(event: PointerEvent & { currentTarget: HTMLElement }) {
    if (disabled() || pending()) return;
    const source = pointer.start(event, selection());
    if (source !== undefined && !props.editor) setSelection(source);
  }

  function updateHover(event: PointerEvent) {
    if (props.editor?.tool) pointer.updateHover(event);
  }

  function cancelDrag() {
    finishPointer();
    // Outside the board, the menu targets the element under the mouse even with pointer capture.
    document.addEventListener("contextmenu", preventCancelMenu, true);
    document.addEventListener("pointerdown", clearCancelMenu, true);
  }

  function preventCancelMenu(event: MouseEvent) {
    if (event.button === 2) event.preventDefault();
    clearCancelMenu();
  }

  function clearCancelMenu() {
    document.removeEventListener("contextmenu", preventCancelMenu, true);
    document.removeEventListener("pointerdown", clearCancelMenu, true);
  }

  function finishPointer(event?: PointerEvent) {
    const press = pointer.release(event);
    if (!press) return;
    const { destination, from, piece, previousSelection, start } = press;
    if (destination === from && !press.dragged && !(props.editor && press.held)) {
      buttons[orient(from, props.flipped)]?.focus({ preventScroll: true });
      activateSquare(from, previousSelection);
      return;
    }
    const move = destination !== null ? moveHints()?.destinations.get(destination) : undefined;
    if (destination === null || destination === from || !piece || (!props.editor && !move)) {
      if (piece && start) transitions.slide(piece, start, from, performance.now());
      setSelection(previousSelection);
      return;
    }
    buttons[orient(destination, props.flipped)]?.focus({ preventScroll: true });
    if (props.editor) {
      drop = { from, to: destination, start: start ?? center(from) };
      props.editor.move(from, destination);
    } else if (move) {
      placePiece(move, start);
    }
  }

  function navigate(event: KeyboardEvent, index: number) {
    if (event.key === "Escape") {
      finishPointer();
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
    <div ref={frame} class={styles.frame} data-feedback={props.feedback} data-variation={props.variation}
      style={{ "--projection": scene() ? String(Math.cos(angle())) : undefined }}
      data-tilted={scene() ? "" : undefined}
      onContextMenu={event => event.preventDefault()}>
      <canvas ref={canvas} class={styles.surface} aria-hidden="true" />
      {scene()?.pieces}
      {scene()?.overlay}
      <div
        class={styles.board}
        role="grid"
        inert={!!pending()}
        aria-label="Chessboard"
        aria-disabled={disabled()}
        style={{ "--board-size": boardSize }}
        onPointerEnter={updateHover}
        onPointerLeave={pointer.clearHover}
        onPointerDown={startPointer}
        onPointerMove={event => { updateHover(event); pointer.move(event); }}
        onPointerUp={finishPointer}
        onPointerCancel={finishPointer}
        onLostPointerCapture={finishPointer}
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
                    if (props.moveGrade && index() === props.game.lastMove?.to) text += ", " + props.moveGrade;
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
                        data-destination={training() ? !disabled() : !!props.editor || hint() !== undefined}
                        data-drag-source={!!pickupPiece(index())}
                        tabIndex={focusIndex() === screen ? 0 : -1}
                        onFocus={() => setFocusIndex(screen)}
                        onKeyDown={(event) => navigate(event, screen)}
                        onClick={(event) => {
                          // Pointer activation uses pointerup for fractional coordinates and drag handling.
                          if (event.detail === 0 && !pointer.active()) activateSquare(index());
                        }}
                      />
                    </div>
                  );
                }}
              </Index>
            </div>
          )}
        </Index>
        <Show when={badge()}>{grade => (
          <span class={styles.badge} data-quality={grade().quality} aria-hidden="true"
            style={{
              left: Math.min(grade().x + .42, boardSize - .21) * 100 / boardSize + "%",
              top: Math.max(grade().y - .42, .27) * 100 / boardSize + "%",
            }}>
            <MoveGradeIcon quality={grade().quality} />
          </span>
        )}</Show>
      </div>
      <Show when={training()}>
        <div class={styles.prompt} role="status" data-black={props.flipped}>
          <Show when={props.training?.target} keyed>{target => (
            <span aria-label={`${props.flipped ? "Black" : "White"} ${target.label}`}>{target.label}</span>
          )}</Show>
        </div>
      </Show>
      <Show when={pending()}>{move => (
        <div class={styles.picker}>
          <PromotionPicker destination={orient(move().to, props.flipped)} turn={props.game.position.turn} input={props.promotion} />
        </div>
      )}</Show>
    </div>
  );
}
