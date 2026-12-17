import { boardSize, files } from "./board-position";
import type { BoardSquares } from "./board-position";
import { drawPiece } from "./piece-art";

const squareSize = 100;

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

export function squareAt(canvas: HTMLCanvasElement, clientX: number, clientY: number) {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  const x = clientX - left;
  const y = clientY - top;
  if (x < 0 || y < 0 || x >= width || y >= height) return null;

  const column = Math.floor(x * boardSize / width);
  const row = Math.floor(y * boardSize / height);
  return row * boardSize + column;
}

export function drawBoard(
  canvas: HTMLCanvasElement,
  squares: BoardSquares,
  selected: number | null,
  selectionOpacity: number,
) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Chess requires a 2D canvas context.");

  const scale = canvas.width / (boardSize * squareSize);
  const step = canvas.width / boardSize;
  context.font = "bold 14px system-ui";
  for (const [row, rank] of squares.entries()) {
    for (const [column, piece] of rank.entries()) {
      const light = (row + column) % 2 === 0;
      context.setTransform(scale, 0, 0, scale, column * step, row * step);
      context.fillStyle = light ? "#ced3d3" : "#707c83";
      context.fillRect(0, 0, squareSize, squareSize);

      if (selected === row * boardSize + column) {
        context.globalAlpha = selectionOpacity;
        context.fillStyle = "#ffce5533";
        context.fillRect(0, 0, squareSize, squareSize);
        context.strokeStyle = "#ffca52";
        context.lineJoin = "miter";
        context.lineWidth = 4;
        context.strokeRect(2, 2, squareSize - 4, squareSize - 4);
        context.globalAlpha = 1;
      }

      context.fillStyle = light ? "#48565d" : "#f4f6f6";
      if (column === 0) context.fillText(String(boardSize - row), 4, 15);
      if (row === boardSize - 1) context.fillText(files.charAt(column), 87, 95);
      if (piece) drawPiece(context, piece);
    }
  }
}
