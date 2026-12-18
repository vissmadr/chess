import { createEffect } from "solid-js";
import type { Piece } from "../rules/index.ts";
import { drawPiece } from "./piece-art";

const keyboard = "M4 5h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V7q0-2 2-2ZM6 9h0M10 9h0M14 9h0M18 9h0";

const paths = {
  editor: "M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4",
  puzzle: "M3 4h6a3 3 0 1 1 6 0h5v6a3 3 0 1 0 0 6v5h-6a3 3 0 1 0-6 0H3z",
  flip: "M3 8h17l-5-5M21 16H4l5 5",
  coordinates: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 3v18M15 3v18M3 9h18M3 15h18",
  keyboard: keyboard + "M6 12h0M10 12h0M14 12h0M18 12h0M8 15.5h8",
  hideKeyboard: keyboard + "M8 12l4 4 4-4",
  enter: "M20 5v8H4m5-5-5 5 5 5",
  trophy: "M6 3h12v5a6 6 0 0 1-12 0ZM6 5H2v1q0 5 5 5M18 5h4v1q0 5-5 5M12 14v4M8 21l1-3h6l1 3Z",
  first: "M6 5v14M18 5l-7 7 7 7",
  previous: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  last: "M18 5v14M6 5l7 7-7 7",
  undo: "M9 4L3 10l6 6M4 10h10q7 0 7 6v3",
  evaluation: "M4 20v-6h3v6zM11 20V9h3v11zM18 20V4h3v16z",
  ai: "M4 7h16v13H4zM12 3v4M9 12v2M15 12v2M1 12v3M23 12v3",
  moves: "M3 5h1M3 12h1M3 19h1M9 5h12M9 12h12M9 19h12",
};

export function Icon(props: { name: keyof typeof paths }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d={paths[props.name]} />
    </svg>
  );
}

export function PieceIcon(props: { piece: Piece }) {
  let canvas!: HTMLCanvasElement;
  createEffect(() => {
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Chess requires a 2D canvas context.");
    context.clearRect(0, 0, 100, 100);
    drawPiece(context, props.piece);
  });
  return <canvas ref={canvas} width="100" height="100" aria-hidden="true" />;
}
