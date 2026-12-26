import { createEffect } from "solid-js";
import type { Piece } from "../rules/index.ts";
import { drawPiece } from "./board/piece-art";

const paths = {
  add: "M5 12h14M12 5v14",
  editor: "M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4",
  programs: "M9 5H5v16h14V5h-4M9 3h6v4H9zM8 13l3 3 5-5",
  puzzle: "M3 4h6a3 3 0 1 1 6 0h5v6a3 3 0 1 0 0 6v5h-6a3 3 0 1 0-6 0H3z",
  endgame: "M12 2v5M9.5 4h5M12 9c-3-4-10-2-9 3l3 6h12l3-6c1-5-6-7-9-3Zm-6 9v3h12v-3M12 9v4",
  book: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  flip: "M3 8h17l-5-5M21 16H4l5 5",
  coordinates: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 3v18M15 3v18M3 9h18M3 15h18",
  enter: "M20 5v8H4m5-5-5 5 5 5",
  cancel: "M5 5l14 14M19 5 5 19",
  folder: "M3 19V5h7l2 3h8v3M3 19l3-8h16l-3 8Z",
  trophy: "M6 3h12v5a6 6 0 0 1-12 0ZM6 5H2v1q0 5 5 5M18 5h4v1q0 5-5 5M12 14v4M8 21l1-3h6l1 3Z",
  first: "M6 5v14M18 5l-7 7 7 7",
  previous: "M15 5l-7 7 7 7",
  next: "M9 5l7 7-7 7",
  last: "M18 5v14M6 5l7 7-7 7",
  undo: "M9 4L3 10l6 6M4 10h10q7 0 7 6v3",
  analysis: "M2 12h2m4 0h8m4 0h2M4 7h4v10H4zM16 7h4v10h-4zM8 5v14M16 5v14",
  evaluation: "M3 4v16h18M6 14l5-6 4 4 6-8",
  repertoire: "M6 8v8m0-3h6q6 0 6-5M3 3h6v5H3zM3 16h6v5H3zM15 3h6v5h-6z",
  settings: "M3 6h3m4 0h11M3 12h11m4 0h3M3 18h3m4 0h11M6 6a2 2 0 1 0 4 0 2 2 0 1 0-4 0M14 12a2 2 0 1 0 4 0 2 2 0 1 0-4 0M6 18a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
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
  return <canvas ref={canvas} width="100" height="100" aria-hidden="true"
    style={{ filter: "brightness(var(--piece-brightness, 100%))" }} />;
}
