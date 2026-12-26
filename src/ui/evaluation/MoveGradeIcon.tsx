import type { EvaluatedPosition } from "./game-evaluation";

const paths = {
  Brilliant: "M7.5 4.5H11l-.4 9H8zM8 16h3v3H8zM13 4.5h3.5l-.5 9h-2.6zM13.2 16h3v3h-3z",
  Great: "M10 4.5h4l-.6 9h-2.8zM10.5 16h3v3h-3z",
  Book: "M4.5 6q4-.6 6.7 1v11q-3-1.6-6.7-1zM19.5 6q-4-.6-6.7 1v11q3-1.6 6.7-1z",
  Best: "M12 4l2.4 5 5.6.7-4.1 3.9 1 5.4-4.9-2.6L7.1 19l1-5.4L4 9.7 9.6 9z",
  Good: "M3.5 12l2.8-2.8 4 4 7.5-7.5 2.8 2.8-10.3 10.3z",
  Inaccuracy: "M5.5 6Q7 4.5 9.7 4.5c4.5 0 5 4.8 2.1 7L10 13.2v.8H7.4v-1.3c0-2.3 3.1-2.7 3.1-4.3 0-1.5-2-1.5-3.6 0zM7.2 16h3v3h-3zM14.7 5h3.6l-.5 9h-2.6zM15 16h3v3h-3z",
  Mistake: "M8 6q1.6-1.5 4.2-1.5c4.7 0 5.2 5 2.1 7.3L12.8 13v1.3H10v-1.6c0-2.3 3.2-2.8 3.2-4.3 0-1.5-2.1-1.6-3.8 0zM10 16.4h3v3h-3z",
  Blunder: "M4.5 6q1.4-1.3 3.6-1.3c4.2 0 4.6 4.8 2 6.8L8.8 13v1H6.4v-1.5c0-2 2.8-2.7 2.8-4.1 0-1.5-1.9-1.5-3.5 0zM6.3 16H9v2.8H6.3zM12.5 6q1.4-1.3 3.6-1.3c4.2 0 4.6 4.8 2 6.8L16.8 13v1h-2.4v-1.5c0-2 2.8-2.7 2.8-4.1 0-1.5-1.9-1.5-3.5 0zM14.3 16H17v2.8h-2.7z",
};

export function MoveGradeIcon(props: { quality: NonNullable<EvaluatedPosition["quality"]> }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="12" fill="currentColor" />
      <path d={paths[props.quality]} fill="white" />
    </svg>
  );
}
