import type { OpeningHint } from "../openings/training.ts";
import { boardSize, colorOf, pieceAt, squareName } from "../rules/index.ts";
import type { BoardSquares, LegalMove, Move, Piece } from "../rules/index.ts";
import type { BoardConfig } from "./board-config";
import { coordinateLabel } from "./coordinate-training";
import type { CoordinateAnswer, TrainingMode } from "./coordinate-training";
import { drawFragments, drawPiece } from "./piece-art";

const squareSize = 100;
const squareMiddle = squareSize / 2;

export type CoordinateMode = "none" | "edges" | "all";

// Positions are measured in squares from the top left of the board.
export type BoardPoint = { x: number; y: number };

export type MovingPiece = {
  piece: Piece;
  position: BoardPoint;
  hiddenSquare?: number;
  opacity?: number;
  scale?: number;
};

type BoardDrawing = {
  selected: number | null;
  flipped: boolean;
  coordinates: CoordinateMode;
  training: { mode: TrainingMode; feedback: CoordinateAnswer | undefined } | undefined;
  preview: Move | undefined;
  openingHint: OpeningHint | undefined;
  lastMove: { from: number; to: number } | null;
  checkedKing: number | null;
  moveHints: ReadonlyMap<number, LegalMove> | null;
  hintOpacity: number;
  dropTarget: number | null;
  movingPieces: MovingPiece[];
  impact: { piece: Piece; square: number; progress: number } | null;
  promotion: { square: number; progress: number } | null;
};

export function createDrawLoop(drawFrame: (time: number) => boolean) {
  let pendingFrame: number | null = null;

  function requestDraw() {
    if (pendingFrame !== null) return;
    pendingFrame = requestAnimationFrame((time) => {
      pendingFrame = null;
      if (drawFrame(time)) requestDraw();
    });
  }

  function cancelDraw() {
    if (pendingFrame === null) return;
    cancelAnimationFrame(pendingFrame);
    pendingFrame = null;
  }

  return { requestDraw, cancelDraw };
}

export function boardPointAt(canvas: HTMLCanvasElement, clientX: number, clientY: number): BoardPoint {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  return { x: (clientX - left) * boardSize / width, y: (clientY - top) * boardSize / height };
}

export function squareAt({ x, y }: BoardPoint) {
  if (x >= 0 && x < boardSize && y >= 0 && y < boardSize) {
    return Math.floor(y) * boardSize + Math.floor(x);
  }
  return null;
}

export function orient(index: number, flipped: boolean) {
  return flipped ? boardSize ** 2 - 1 - index : index;
}

export function squareCenter(index: number): BoardPoint {
  return { x: index % boardSize + 0.5, y: Math.floor(index / boardSize) + 0.5 };
}

function drawPreview(context: CanvasRenderingContext2D, step: number, move: Move, flipped: boolean) {
  const from = squareCenter(orient(move.from, flipped));
  const to = squareCenter(orient(move.to, flipped));
  context.save();
  context.setTransform(step, 0, 0, step, 0, 0);
  context.lineJoin = "round";
  context.strokeStyle = "#493216";
  context.lineWidth = .09;
  context.beginPath();
  context.rect(from.x - .45, from.y - .45, .9, .9);
  context.rect(to.x - .45, to.y - .45, .9, .9);
  context.stroke();
  context.strokeStyle = "#ffcc75";
  context.lineWidth = .055;
  context.stroke();

  context.translate(from.x, from.y);
  context.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  const tip = Math.hypot(to.x - from.x, to.y - from.y) - .08;
  context.beginPath();
  context.moveTo(.3, -.065);
  context.lineTo(tip - .32, -.065);
  context.lineTo(tip - .32, -.18);
  context.lineTo(tip, 0);
  context.lineTo(tip - .32, .18);
  context.lineTo(tip - .32, .065);
  context.lineTo(.3, .065);
  context.closePath();
  context.fillStyle = "#ffcc75";
  context.fill();
  context.strokeStyle = "#493216";
  context.lineWidth = .025;
  context.stroke();
  context.restore();
}

function outlineTarget(context: CanvasRenderingContext2D, mode: TrainingMode, row: number, column: number) {
  const width = 8;
  context.fillStyle = "#ffcc75";
  if (mode !== "Files" || row === 0) context.fillRect(0, 0, squareSize, width);
  if (mode !== "Files" || row === boardSize - 1) context.fillRect(0, squareSize - width, squareSize, width);
  if (mode !== "Ranks" || column === 0) context.fillRect(0, 0, width, squareSize);
  if (mode !== "Ranks" || column === boardSize - 1) context.fillRect(squareSize - width, 0, width, squareSize);
}

function drawPromotion(context: CanvasRenderingContext2D, progress: number) {
  const remaining = 1 - progress;
  const expansion = 1 - remaining ** 3;
  const radius = 36 + 45 * expansion;
  context.save();
  context.translate(squareMiddle, squareMiddle);

  const glow = context.createRadialGradient(0, 0, 14, 0, 0, radius + 16);
  glow.addColorStop(0, "#fff3ba");
  glow.addColorStop(0.55, "#ffca65a0");
  glow.addColorStop(1, "#ffca6500");
  context.globalAlpha = 0.7 * remaining ** 2;
  context.fillStyle = glow;
  context.fillRect(-radius - 16, -radius - 16, 2 * (radius + 16), 2 * (radius + 16));

  context.globalAlpha = remaining ** 2;
  context.strokeStyle = "#ffe197";
  context.lineWidth = 1 + 2 * remaining;
  context.beginPath();
  context.arc(0, 0, radius, 0, 2 * Math.PI);
  context.stroke();

  context.globalAlpha = remaining;
  context.strokeStyle = "#fff0bc";
  context.lineWidth = 2.5 * remaining;
  context.lineCap = "round";
  context.beginPath();
  for (let spark = 0; spark < 10; spark++) {
    const angle = (spark + 0.4) * Math.PI / 5;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    const distance = radius + (spark % 2 === 0 ? 13 : 4) * expansion;
    const tail = distance - 10 * remaining;
    context.moveTo(x * tail, y * tail);
    context.lineTo(x * distance, y * distance);
  }
  context.stroke();
  context.restore();
}

export function drawBoard(
  canvas: HTMLCanvasElement,
  squares: BoardSquares | null,
  appearance: BoardConfig["appearance"],
  drawing: BoardDrawing,
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Chess requires a 2D canvas context.");

  // Eight-digit colors can let the previous frame show through.
  if (appearance.lightSquareColor.length === 9 || appearance.darkSquareColor.length === 9) {
    context.resetTransform();
    context.clearRect(0, 0, canvas.width, canvas.height);
  }
  const scale = canvas.width / (boardSize * squareSize);
  const step = canvas.width / boardSize;
  const moveDotRadius = squareSize * appearance.moveDotRadiusPercent / 100;
  const captureRingWidth = squareSize * appearance.captureRingWidthPercent / 100;
  const captureRingRadius = squareMiddle - captureRingWidth / 2;
  const dropOutlineWidth = squareSize * appearance.dropOutlineWidthPercent / 100;
  const centered = drawing.coordinates === "all";
  const mode = drawing.training?.mode ?? "Squares";
  const answer = drawing.training?.feedback;
  context.font = centered ? "bold 40px system-ui" : "bold 14px system-ui";
  context.textAlign = centered ? "center" : "left";
  context.textBaseline = centered ? "middle" : "alphabetic";
  for (let row = 0; row < boardSize; row++) {
    for (let column = 0; column < boardSize; column++) {
      const index = orient(row * boardSize + column, drawing.flipped);
      const piece = squares && pieceAt(squares, index);
      const light = (row + column) % 2 === 0;
      context.setTransform(scale, 0, 0, scale, column * step, row * step);
      context.fillStyle = light ? appearance.lightSquareColor : appearance.darkSquareColor;
      context.fillRect(0, 0, squareSize, squareSize);

      if (index === drawing.lastMove?.from || index === drawing.lastMove?.to) {
        context.fillStyle = appearance.lastMoveColor;
        context.fillRect(0, 0, squareSize, squareSize);
      }
      if (index === drawing.checkedKing) {
        context.fillStyle = appearance.checkColor;
        context.fillRect(0, 0, squareSize, squareSize);
      }
      if (index === drawing.selected) {
        context.fillStyle = appearance.sourceHighlightColor;
        context.fillRect(0, 0, squareSize, squareSize);
      }
      if (index === drawing.openingHint?.from || index === drawing.openingHint?.to) {
        context.fillStyle = "#ffcc7555";
        context.fillRect(0, 0, squareSize, squareSize);
        outlineTarget(context, "Squares", row, column);
      }
      if (answer) {
        const label = coordinateLabel(mode, index);
        if (label === answer.clicked) {
          context.fillStyle = label === answer.target ? "#28c566cf" : "#f53e42cf";
          context.fillRect(0, 0, squareSize, squareSize);
        } else if (label === answer.target) {
          outlineTarget(context, mode, row, column);
        }
      }

      const hint = drawing.moveHints?.get(index);
      if (drawing.hintOpacity > 0 && hint) {
        const capture = hint.capture !== undefined;
        context.globalAlpha = drawing.hintOpacity;
        context.beginPath();
        context.arc(squareMiddle, squareMiddle, capture ? captureRingRadius : moveDotRadius, 0, 2 * Math.PI);
        if (capture) {
          context.strokeStyle = appearance.moveHintColor;
          context.lineWidth = captureRingWidth;
          context.stroke();
        } else {
          context.fillStyle = appearance.moveHintColor;
          context.fill();
        }
        context.globalAlpha = 1;
      }

      if (index === drawing.dropTarget) {
        const inset = dropOutlineWidth / 2;
        context.strokeStyle = appearance.dropOutlineColor;
        context.lineJoin = "miter";
        context.lineWidth = dropOutlineWidth;
        context.strokeRect(inset, inset, squareSize - dropOutlineWidth, squareSize - dropOutlineWidth);
      }

      const lightBackground = centered && piece ? colorOf(piece) === "white" : light;
      const labelColor = lightBackground ? appearance.lightSquareLabelColor : appearance.darkSquareLabelColor;
      if (drawing.coordinates === "edges") {
        context.fillStyle = labelColor;
        if (column === 0) context.fillText(squareName(index).charAt(1), 4, 15);
        if (row === boardSize - 1) context.fillText(squareName(index).charAt(0), 87, 95);
      }
      if (piece && !drawing.movingPieces.some((moving) => moving.hiddenSquare === index)) drawPiece(context, piece);
      if (centered) {
        const label = coordinateLabel(mode, index);
        if (piece) {
          context.strokeStyle = lightBackground ? appearance.darkSquareLabelColor : appearance.lightSquareLabelColor;
          context.lineWidth = 6;
          context.lineJoin = "round";
          context.strokeText(label, squareMiddle, squareMiddle);
        }
        context.fillStyle = labelColor;
        context.fillText(label, squareMiddle, squareMiddle);
      }
    }
  }

  if (drawing.promotion) {
    const { square, progress } = drawing.promotion;
    const position = squareCenter(orient(square, drawing.flipped));
    context.setTransform(scale, 0, 0, scale, (position.x - 0.5) * step, (position.y - 0.5) * step);
    drawPromotion(context, progress);
  }

  if (drawing.impact) {
    const { piece, square, progress } = drawing.impact;
    const position = squareCenter(orient(square, drawing.flipped));
    context.setTransform(scale, 0, 0, scale, (position.x - 0.5) * step, (position.y - 0.5) * step);
    if (progress <= 0) drawPiece(context, piece);
    else drawFragments(context, piece, progress);
  }

  for (const moving of drawing.movingPieces) {
    const size = moving.scale ?? 1;
    const x = (moving.position.x - size / 2) * step;
    const y = (moving.position.y - size / 2) * step;
    context.setTransform(scale * size, 0, 0, scale * size, x, y);
    context.globalAlpha = moving.opacity ?? 1;
    drawPiece(context, moving.piece);
    context.globalAlpha = 1;
  }

  if (drawing.preview) drawPreview(context, step, drawing.preview, drawing.flipped);
}
