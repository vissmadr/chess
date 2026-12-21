import { boardSize, pieceAt } from "../../rules/index.ts";
import type { BoardSquares, Game, Move, Piece } from "../../rules/index.ts";
import type { BoardPoint } from "./geometry.ts";
import type { BoardConfig } from "./config.ts";

export type MovingPiece = {
  piece: Piece;
  position: BoardPoint;
  hiddenSquare?: number;
  opacity?: number;
  scale?: number;
};

export type Drop = { from: number; to: number; start: BoardPoint };
type Slide = { from: BoardPoint; to: number; piece: Piece; startedAt: number };
type Effect = { piece: Piece; square: number; startedAt: number };

type PieceFade = {
  square: number;
  piece: Piece;
  startedAt: number;
  from: number;
  to: 0 | 1;
};

export function easeOutRemaining(time: number, startedAt: number, duration: number) {
  if (duration === 0) return 0;
  const progress = Math.min(1, Math.max(0, (time - startedAt) / duration));
  return (1 - progress) ** 3;
}

function fadeOpacity(fade: PieceFade, time: number, duration: number) {
  return fade.to + (fade.from - fade.to) * easeOutRemaining(time, fade.startedAt, duration);
}

function updateFades(
  fades: PieceFade[],
  previous: BoardSquares,
  next: BoardSquares,
  time: number,
  duration: number,
  drag: Move | null,
) {
  function fade(square: number, piece: Piece, to: 0 | 1) {
    const active = fades.findIndex(entry => entry.square === square && entry.piece === piece);
    const current = fades[active];
    // Reverse a recent edit from the opacity already on screen.
    const from = current ? fadeOpacity(current, time, duration) : 1 - to;
    if (current) fades.splice(active, 1);
    if (from !== to) fades.push({ square, piece, startedAt: time, from, to });
  }

  for (let square = 0; square < boardSize ** 2; square++) {
    if (square === drag?.from) continue;
    const before = pieceAt(previous, square);
    const after = pieceAt(next, square);
    if (before === after && square !== drag?.to) continue;
    if (before) fade(square, before, 0);
    // The held piece already has a movement animation.
    if (after && square !== drag?.to) fade(square, after, 1);
  }
}

function requirePiece(squares: BoardSquares, square: number) {
  const piece = pieceAt(squares, square);
  if (!piece) throw new Error(`Missing animation piece at square ${square}.`);
  return piece;
}

function effectAt(effect: Effect | null, time: number, duration: number) {
  if (!effect || duration === 0 || time >= effect.startedAt + duration) return null;
  const { piece, square, startedAt } = effect;
  return { piece, square, progress: (time - startedAt) / duration };
}

export function createPieceTransitions(center: (index: number) => BoardPoint, timing: () => BoardConfig["animation"]) {
  let slides: Slide[] = [];
  let fades: PieceFade[] = [];
  let capture: Effect | null = null;
  let promotion: Effect | null = null;
  const fadeDuration = () => timing().moveDurationMs * 0.8;

  function reset() {
    slides = [];
    fades = [];
    capture = null;
    promotion = null;
  }

  function pickup(square: number) {
    slides = slides.filter(slide => slide.to !== square);
    fades = fades.filter(fade => fade.square !== square);
    if (promotion?.square === square) promotion = null;
  }

  function slide(piece: Piece, from: BoardPoint, to: number, startedAt: number) {
    slides.push({ piece, from, to, startedAt });
  }

  function play(game: Game, start: BoardPoint | undefined, startedAt: number) {
    const { lastMove: move, previous } = game;
    if (!move || !previous) throw new Error("Missing move to animate.");
    slides = [];
    fades = fades.filter(fade => fade.square !== move.from && fade.square !== move.to
      && fade.square !== move.capture && fade.square !== move.castle?.rook && fade.square !== move.castle?.through);
    capture = null;
    promotion = null;

    const from = start ?? center(move.from);
    const to = center(move.to);
    const distance = Math.hypot(to.x - from.x, to.y - from.y);
    const duration = timing().moveDurationMs;
    // The promotion picker already displays the pawn on its destination.
    if (distance > 0) slide(requirePiece(previous.position.squares, move.from), from, move.to, startedAt);
    if (move.promotion) {
      const piece = requirePiece(game.position.squares, move.to);
      promotion = { piece, square: move.to, startedAt: startedAt + (distance > 0 ? duration : 0) };
    }
    if (move.capture !== undefined) {
      const piece = requirePiece(previous.position.squares, move.capture);
      // Invert the cubic ease-out to start breaking at half a square from arrival.
      const approach = distance > 0.5 ? 1 - Math.cbrt(0.5 / distance) : 0;
      capture = { piece, square: move.capture, startedAt: startedAt + approach * duration };
    }
    if (move.castle) {
      const { rook, through } = move.castle;
      slide(requirePiece(previous.position.squares, rook), center(rook), through, startedAt);
    }
  }

  function change(previous: BoardSquares, next: BoardSquares, drop: Drop | null, startedAt: number) {
    capture = null;
    promotion = null;
    slides = slides.filter(slide => slide.to !== drop?.to && pieceAt(next, slide.to) === slide.piece);
    updateFades(fades, previous, next, startedAt, fadeDuration(), drop);
    if (drop) slide(requirePiece(next, drop.to), drop.start, drop.to, startedAt);
  }

  function frame(time: number) {
    const { moveDurationMs, captureDurationMs, promotionDurationMs } = timing();
    const fadeMs = fadeDuration();
    fades = fades.filter(fade => fadeMs > 0 && time < fade.startedAt + fadeMs);
    slides = slides.filter(slide => moveDurationMs > 0 && time < slide.startedAt + moveDurationMs);
    const movingPieces: MovingPiece[] = [];
    for (const fade of fades) {
      const opacity = fadeOpacity(fade, time, fadeMs);
      const moving: MovingPiece = {
        piece: fade.piece, position: center(fade.square), opacity, scale: 0.8 + 0.2 * opacity,
      };
      if (fade.to === 1) moving.hiddenSquare = fade.square;
      movingPieces.push(moving);
    }
    for (const { piece, from, to, startedAt } of slides) {
      const remaining = easeOutRemaining(time, startedAt, moveDurationMs);
      const destination = center(to);
      const position = {
        x: destination.x + (from.x - destination.x) * remaining,
        y: destination.y + (from.y - destination.y) * remaining,
      };
      movingPieces.push({ piece, position, hiddenSquare: to });
    }
    const impact = effectAt(capture, time, captureDurationMs);
    const pending = promotion !== null && time < promotion.startedAt && promotionDurationMs > 0;
    const burst = pending ? null : effectAt(promotion, time, promotionDurationMs);
    if (burst) {
      movingPieces.push({
        piece: burst.piece, position: center(burst.square), hiddenSquare: burst.square,
        scale: 1 + 0.18 * (1 - burst.progress) ** 3,
      });
    }
    const active = movingPieces.length > 0 || !!impact || pending;
    return { movingPieces, impact, promotion: burst, active };
  }

  return { reset, pickup, slide, play, change, frame };
}
