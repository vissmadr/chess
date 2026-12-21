import { boardSize } from "../../rules/index.ts";

// Positions are measured in squares from the top left of the board.
export type BoardPoint = { x: number; y: number };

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
