import type { Piece } from "../../rules/index.ts";
import type { BoardConfig } from "./config.ts";
import { boardPointAt, orient, squareAt, squareCenter } from "./geometry.ts";
import type { BoardPoint } from "./geometry.ts";
import { easeOutRemaining } from "./piece-transitions.ts";

type Cursor = { clientX: number; clientY: number };
type Press = {
  id: number;
  layer: HTMLElement;
  from: number;
  piece: Piece | null;
  previousSelection: number | null;
  origin: Cursor;
  cursor: Cursor;
  dragged: boolean;
  pickup: { offset: BoardPoint; startedAt: number } | null;
};

export function createBoardPointer(options: {
  config: BoardConfig;
  canvas: () => HTMLCanvasElement;
  flipped: () => boolean;
  reducedMotion: () => boolean;
  piece: (square: number) => Piece | null;
  pickup: (square: number) => void;
  cancel: () => void;
  requestDraw: () => void;
}) {
  let press: Press | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hover: Cursor | null = null;

  function point(cursor: Cursor) {
    return boardPointAt(options.canvas(), cursor.clientX, cursor.clientY);
  }

  function square(position: BoardPoint) {
    const index = squareAt(position);
    return index === null ? null : orient(index, options.flipped());
  }

  function grab(current: Press) {
    clearTimeout(timer);
    timer = undefined;
    const origin = squareCenter(orient(current.from, options.flipped()));
    const target = point(current.cursor);
    current.pickup = {
      offset: { x: origin.x - target.x, y: origin.y - target.y },
      startedAt: performance.now(),
    };
    options.pickup(current.from);
    current.layer.setAttribute("data-holding", "");
    options.requestDraw();
  }

  function start(event: PointerEvent & { currentTarget: HTMLElement }, previousSelection: number | null) {
    if (press || !event.isPrimary || event.button !== 0) return;
    const from = square(point(event));
    if (from === null) return;
    const { pointerId, currentTarget, clientX, clientY } = event;
    currentTarget.setPointerCapture(pointerId);
    const origin = { clientX, clientY };
    const current: Press = {
      id: pointerId, layer: currentTarget, from, piece: options.piece(from), previousSelection,
      origin, cursor: origin, dragged: false, pickup: null,
    };
    press = current;
    if (!current.piece) return;
    const { pickupDelayMs } = options.config.input;
    if (pickupDelayMs === 0) grab(current);
    else timer = setTimeout(() => grab(current), pickupDelayMs);
    return from;
  }

  function track(current: Press, { clientX, clientY }: Cursor) {
    current.cursor = { clientX, clientY };
    const distance = Math.hypot(clientX - current.origin.clientX, clientY - current.origin.clientY);
    current.dragged ||= distance > 0 && distance >= options.config.input.dragThresholdPx;
  }

  function move(event: PointerEvent) {
    if (!press || press.id !== event.pointerId) return;
    // Pressing a second mouse button sends pointermove instead of another pointerdown.
    if (event.buttons & 2) return options.cancel();
    track(press, event);
    if (!press.piece) return;
    if (press.pickup) options.requestDraw();
    else if (press.dragged) grab(press);
  }

  function updateHover(event: PointerEvent) {
    if (!event.isPrimary || event.pointerType === "touch") return;
    hover = { clientX: event.clientX, clientY: event.clientY };
    options.requestDraw();
  }

  function clearHover() {
    if (!hover) return;
    hover = null;
    options.requestDraw();
  }

  function clear() {
    if (!press) return;
    const { id, layer, pickup } = press;
    press = null;
    clearTimeout(timer);
    timer = undefined;
    if (layer.hasPointerCapture(id)) layer.releasePointerCapture(id);
    if (pickup) {
      layer.removeAttribute("data-holding");
      options.requestDraw();
    }
  }

  function keepSource(square: number) {
    if (!press) return;
    if (!press.piece || press.from !== square) return clear();
    // Canceling this drag must not restore a selection from the previous position.
    press.previousSelection = null;
  }

  function pickupPosition(current: Press, target: BoardPoint, time: number) {
    if (!current.pickup || options.reducedMotion()) return null;
    const { offset, startedAt } = current.pickup;
    if (offset.x === 0 && offset.y === 0) return null;
    const remaining = easeOutRemaining(time, startedAt, options.config.animation.pickupDurationMs);
    if (remaining === 0) return null;
    return { x: target.x + offset.x * remaining, y: target.y + offset.y * remaining };
  }

  function frame(time: number) {
    const held = press?.pickup ? press : null;
    const cursor = held?.cursor ?? hover;
    if (!cursor) return;
    const target = point(cursor);
    const pickup = held && pickupPosition(held, target, time);
    return { from: held?.from, piece: held?.piece, position: pickup ?? target, target: square(target), moving: !!pickup };
  }

  function release(event?: PointerEvent) {
    if (!press || (event && press.id !== event.pointerId)) return;
    const current = press;
    const canceled = event?.type !== "pointerup";
    if (canceled) clearHover();
    else track(current, event);
    clear();
    const target = point(current.cursor);
    const start = current.pickup ? pickupPosition(current, target, performance.now()) ?? target : undefined;
    return {
      from: current.from, piece: current.piece, previousSelection: current.previousSelection,
      dragged: current.dragged, held: !!current.pickup && options.config.input.pickupDelayMs > 0,
      destination: canceled ? null : square(target), start,
    };
  }

  function scroll() {
    if (press?.pickup || hover) options.requestDraw();
  }

  return { start, move, release, clear, keepSource, frame, scroll, updateHover, clearHover, active: () => !!press };
}
