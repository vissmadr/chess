import type { Piece } from "../rules/index.ts";

// SVG paths in a 100 × 100 square. Both colors share the same geometry.
const base = "M22 89 V84 Q22 74 32 74 H68 Q78 74 78 84 V89 Z";
const baseShadow = "M65 74 Q73 78 71 85 H22 V89 H78 V84 Q78 74 68 74 Z";

type Shape = {
  name: string;
  layers: [body: string, shade: string][];
  detail?: string;
};

const shapes = {
  P: {
    name: "pawn",
    layers: [
      [
        "M25 89 V84 C25 69 42 74 42 54 H58 C58 74 75 69 75 84 V89 Z",
        "M42 54 H58 C58 74 75 69 75 84 V89 H25 V85 H68 C68 72 49 75 50 61 H41 Z",
      ],
      [
        "M36 56 Q36 50 43 46 A13 13 0 1 1 57 46 Q64 50 64 56 Z",
        "M53 22 Q65 36 50 47 Q56 49 57 53 H37 V56 H64 Q64 50 57 46 A13 13 0 0 0 53 22 Z",
      ],
    ],
  },
  R: {
    name: "rook",
    layers: [
      [
        "M30 75 Q34 56 34 36 H66 Q66 56 70 75 Z",
        "M34 36 H66 Q66 56 70 75 H61 L58 46 L34 42 Z",
      ],
      [
        "M26 19 H36 V28 H44 V18 H56 V28 H64 V19 H74 V34 L67 40 H33 L26 34 Z",
        "M68 19 H74 V34 L67 40 H33 L29 36 H63 L68 32 Z",
      ],
      [base, baseShadow],
    ],
  },
  N: {
    name: "knight",
    layers: [
      [
        "M30 75 C32 62 52 59 51 45 Q46 52 33 53 L26 59 L15 51 L27 30 L36 23 L37 12 Q44 13 48 20 C78 23 84 49 72 75 Z",
        "M48 20 C78 23 84 49 72 75 H57 Q83 37 48 20 M22 56 L31 49 Q47 48 53 37 L51 45 Q46 52 33 53 L26 59 Z",
      ],
      [base, baseShadow],
    ],
    detail: "M33 35 Q36 28 41 31 Q41 36 33 35 M19 49 Q21 44 24 46 L22 50 Z",
  },
  B: {
    name: "bishop",
    layers: [
      [
        "M37 75 C15 55 31 34 45 21 A7 7 0 1 1 55 21 L58 24 L46 44 L52 48 L64 30 C78 46 78 61 63 75 Z",
        "M64 30 C78 46 78 61 63 75 H40 Q73 64 64 30 M55 21 L58 24 L46 44 L43 42 Z",
      ],
      [base, baseShadow],
    ],
  },
  Q: {
    name: "queen",
    layers: [
      [
        "M31 75 L18 43 A8 8 0 1 1 24 40 L35 50 L35 28 A8 8 0 1 1 41 27 L50 46 L59 27 A8 8 0 1 1 65 28 L65 50 L76 40 A8 8 0 1 1 82 43 L69 75 Z",
        "M31 75 Q66 69 76 40 Q86 39 83 27 A8 8 0 0 1 82 43 L69 75 Z",
      ],
      [base, baseShadow],
    ],
  },
  K: {
    name: "king",
    layers: [
      [
        "M45 37 V24 H37 V15 H45 V8 H55 V15 H63 V24 H55 V37 Z",
        "M45 27 L55 24 V37 H45 Z",
      ],
      [
        "M31 75 C-9 48 22 14 50 36 C78 14 109 48 69 75 Z M43 61 V51 C43 36 17 45 43 61 Z M57 61 V51 C57 36 83 45 57 61 Z",
        "M31 75 Q89 67 81 33 Q102 51 69 75 Z",
      ],
      [base, baseShadow],
    ],
  },
} satisfies Record<Uppercase<Piece>, Shape>;

const ivory = { fill: "#fffdf3", shade: "#c5c4ba", edge: "#292b2c" };
const ebony = { fill: "#46494e", shade: "#2c2e33", edge: "#121416" };

function makePiece(shape: Shape, white: boolean) {
  return {
    label: `${white ? "White" : "Black"} ${shape.name}`,
    colors: white ? ivory : ebony,
    layers: shape.layers.map(([body, shade]) => ({
      body: new Path2D(body),
      shade: new Path2D(shade),
    })),
    detail: new Path2D(shape.detail),
  };
}

const pieces = {
  P: makePiece(shapes.P, true),
  R: makePiece(shapes.R, true),
  N: makePiece(shapes.N, true),
  B: makePiece(shapes.B, true),
  Q: makePiece(shapes.Q, true),
  K: makePiece(shapes.K, true),
  p: makePiece(shapes.P, false),
  r: makePiece(shapes.R, false),
  n: makePiece(shapes.N, false),
  b: makePiece(shapes.B, false),
  q: makePiece(shapes.Q, false),
  k: makePiece(shapes.K, false),
} satisfies Record<Piece, ReturnType<typeof makePiece>>;

export function describe(piece: Piece | null) {
  return piece ? pieces[piece].label : "Empty";
}

export function drawPiece(context: CanvasRenderingContext2D, piece: Piece) {
  const { colors, layers, detail } = pieces[piece];
  context.lineJoin = "round";
  context.lineWidth = 3.2;
  context.strokeStyle = colors.edge;
  for (const { body, shade } of layers) {
    context.fillStyle = colors.fill;
    context.fill(body, "evenodd");
    context.save();
    context.clip(body, "evenodd");
    context.fillStyle = colors.shade;
    context.fill(shade);
    context.restore();
    context.stroke(body);
  }
  context.fillStyle = colors.edge;
  context.fill(detail);
}
