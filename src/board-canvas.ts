import { boardSize, files } from "./board-position";
import type { BoardSquares, Piece } from "./board-position";
import { drawPiece } from "./piece-art";

const squareSize = 100;
const squareMiddle = squareSize / 2;
const captureRingWidth = 8;
const captureRingRadius = squareMiddle - captureRingWidth / 2;
const dropBorderWidth = 5;

// Positions are measured in squares from the top left of the board.
export type BoardPoint = { x: number; y: number };

type MovingPiece = { piece: Piece; position: BoardPoint; hiddenSquare: number };

type BoardDrawing = {
  selected: number | null;
  moveHints: ReadonlySet<number> | null;
  hintOpacity: number;
  dropTarget: number | null;
  movingPiece: MovingPiece | null;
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

export function squareCenter(index: number): BoardPoint {
  return { x: index % boardSize + 0.5, y: Math.floor(index / boardSize) + 0.5 };
}

export function drawBoard(canvas: HTMLCanvasElement, squares: BoardSquares, drawing: BoardDrawing) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Chess requires a 2D canvas context.");

  const scale = canvas.width / (boardSize * squareSize);
  const step = canvas.width / boardSize;
  context.font = "bold 14px system-ui";
  for (const [row, rank] of squares.entries()) {
    for (const [column, piece] of rank.entries()) {
      const index = row * boardSize + column;
      const light = (row + column) % 2 === 0;
      context.setTransform(scale, 0, 0, scale, column * step, row * step);
      context.fillStyle = light ? "#ced3d3" : "#707c83";
      context.fillRect(0, 0, squareSize, squareSize);

      if (index === drawing.selected) {
        context.fillStyle = "#3898cc73";
        context.fillRect(0, 0, squareSize, squareSize);
      }

      if (drawing.hintOpacity > 0 && drawing.moveHints?.has(index)) {
        context.globalAlpha = drawing.hintOpacity;
        context.beginPath();
        context.arc(squareMiddle, squareMiddle, piece ? captureRingRadius : 16, 0, 2 * Math.PI);
        if (piece) {
          context.strokeStyle = "#20262942";
          context.lineWidth = captureRingWidth;
          context.stroke();
        } else {
          context.fillStyle = "#20262942";
          context.fill();
        }
        context.globalAlpha = 1;
      }

      if (index === drawing.dropTarget) {
        const inset = dropBorderWidth / 2;
        context.strokeStyle = "#ffffffbd";
        context.lineJoin = "miter";
        context.lineWidth = dropBorderWidth;
        context.strokeRect(inset, inset, squareSize - dropBorderWidth, squareSize - dropBorderWidth);
      }

      context.fillStyle = light ? "#48565d" : "#f4f6f6";
      if (column === 0) context.fillText(String(boardSize - row), 4, 15);
      if (row === boardSize - 1) context.fillText(files.charAt(column), 87, 95);
      if (piece && index !== drawing.movingPiece?.hiddenSquare) drawPiece(context, piece);
    }
  }

  const moving = drawing.movingPiece;
  if (moving) {
    context.setTransform(scale, 0, 0, scale, (moving.position.x - 0.5) * step, (moving.position.y - 0.5) * step);
    drawPiece(context, moving.piece);
  }
}
