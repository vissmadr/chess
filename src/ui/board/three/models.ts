import type { Piece } from "../../../rules/index.ts";

type Point = [x: number, height: number, z: number];
type Ring = [height: number, radius: number, centerX?: number, depth?: number];
type Model = Uppercase<Piece>;
const turn = Math.PI * 2;

function normal(a: Point, b: Point, c: Point): Point {
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2];
  const u = c[0] - a[0], v = c[1] - a[1], w = c[2] - a[2];
  const nx = y * w - z * v, ny = z * u - x * w, nz = x * v - y * u;
  const length = Math.hypot(nx, ny, nz) || 1;
  return [nx / length, ny / length, nz / length];
}

// Model units are square widths. Y points up and positive Z faces the near player.
export function buildModels() {
  const vertices: number[] = [];
  const indices: number[] = [];
  // WebGL 2 restarts unsigned short triangle strips at this index.
  const restart = 0xffff;
  const ranges = new Map<string, { first: number; count: number }>();

  function pair(a: Point, b: Point, direction: Point) {
    const index = vertices.length / 6;
    vertices.push(...a, ...direction, ...b, ...direction);
    indices.push(index, index + 1);
  }

  function quad(a: Point, b: Point, c: Point, d: Point) {
    const direction = normal(a, b, c);
    pair(a, b, direction);
    pair(d, c, direction);
    indices.push(restart);
  }

  // Revolve the profile. Each ring can shift or narrow to sculpt the knight.
  function lathe(profile: Ring[], sides = 24, centerZ = 0) {
    function point([y, radius, x = 0, depth = radius]: Ring, angle: number): Point {
      return [x + radius * Math.cos(angle), y, centerZ + depth * Math.sin(angle)];
    }
    let low = profile[0];
    if (!low) throw new Error("Empty model profile.");
    for (const high of profile.slice(1)) {
      const ring = low[1] > .0001 ? low : high;
      for (let i = 0; i <= sides; i++) {
        const angle = turn * i / sides;
        const a = point(low, angle);
        const b = point(high, angle);
        pair(a, b, normal(a, b, point(ring, angle + .001)));
      }
      indices.push(restart);
      low = high;
    }
  }

  function bead(y: number, r: number, x = 0, z = 0, sides = 12) {
    const rings: Ring[] = [];
    const steps = r > .1 ? 5 : 3;
    for (let i = -steps; i <= steps; i++) {
      const angle = i * Math.PI / (2 * steps);
      rings.push([y + r * Math.sin(angle), r * Math.cos(angle), x]);
    }
    lathe(rings, sides, z);
  }

  function block(x: number, y: number, z: number, width: number, height: number, depth: number, angle = 0) {
    function corner(i: number, j: number, k: number): Point {
      const u = x + i * width / 2, v = z + k * depth / 2;
      return [u * Math.cos(angle) - v * Math.sin(angle), y + j * height / 2, u * Math.sin(angle) + v * Math.cos(angle)];
    }
    for (const s of [-1, 1]) {
      quad(corner(s, -1, -s), corner(s, 1, -s), corner(s, 1, s), corner(s, -1, s));
      quad(corner(-s, s, -1), corner(-s, s, 1), corner(s, s, 1), corner(s, s, -1));
      quad(corner(-s, -1, s), corner(s, -1, s), corner(s, 1, s), corner(-s, 1, s));
    }
  }

  function knight() {
    // Each section runs from the outer crest to the throat. Turn the sections
    // through the poll and down the nose to keep one smooth, continuous profile.
    type Section = [backX: number, backY: number, frontX: number, frontY: number, halfWidth: number];
    const profile: Section[] = [
      [.224, .23, -.235, .23, .169],
      [.226, .32, -.171, .32, .156],
      [.223, .43, -.062, .43, .125],
      [.201, .56, .014, .53, .106],
      [.156, .69, .024, .592, .104],
      [.083, .804, -.007, .629, .112],
      [-.01, .872, -.057, .619, .132],
      [-.117, .893, -.116, .606, .134],
      [-.183, .845, -.165, .606, .123],
      [-.233, .756, -.192, .587, .094],
      [-.308, .681, -.218, .538, .078],
      [-.381, .625, -.254, .473, .089],
      [-.395, .562, -.308, .457, .081],
      [-.357, .497, -.357, .497, 0],
    ];
    function surface([x, y, u, v, width]: Section, angle: number): Point {
      const t = (1 - Math.cos(angle)) / 2;
      const height = y + (v - y) * t;
      return [x + (u - x) * t, height, width * Math.sin(angle) - .23 * (height - .39)];
    }
    function vertex(index: number, angle: number) {
      const section = profile[index]!;
      const point = surface(section, angle);
      const before = surface(profile[index - 1] ?? section, angle);
      const after = surface(profile[index + 1] ?? section, angle);
      const tangent: Point = [after[0] - before[0], after[1] - before[1], after[2] - before[2]];
      const ring = section[4] ? section : profile[index - 1]!;
      const a = surface(ring, angle);
      const next = surface(ring, angle + .001);
      const direction = normal([0, 0, 0], tangent, [next[0] - a[0], next[1] - a[1], next[2] - a[2]]);
      indices.push(vertices.length / 6);
      vertices.push(...point, ...direction);
    }
    for (let i = 1; i < profile.length; i++) {
      for (let j = 0; j <= 24; j++) {
        vertex(i - 1, turn * j / 24);
        vertex(i, turn * j / 24);
      }
      indices.push(restart);
    }

    // Swept mane and two pointed ears.
    lathe([[.252, .032, .201, .048], [.33, .066, .217, .075], [.48, .083, .215, .081],
      [.608, .082, .19, .078], [.738, .089, .131, .07], [.84, .091, .045, .059],
      [.899, .068, -.043, .048], [.912, 0, -.096]], 18, -.071);
    for (const side of [-1, 1]) {
      lathe([[.806, .06, -.1, .042], [.902, .056, -.101, .038], [.966, .031, -.119, .024],
        [1.055, 0, -.152]], 14, -.11 + side * .065);
    }
  }

  function model(kind: Model) {
    const pawn = kind === "P";
    const r = pawn ? .265 : .327;
    lathe([[0, r - .02], [.02, r], [.064, r], [.078, r - .016], [.085, r - .028],
      [.1, r - .012], [.126, r - .016], [.157, r - .045], [.19, r - .098], [.205, r - .1],
      [.22, r - .08], [.237, r - .082], [.25, 0]]);

    if (kind === "N") {
      knight();
      return;
    }
    if (kind === "R") {
      lathe([[.23, .237], [.26, .214], [.53, .184], [.56, .204], [.58, .25], [.67, .25],
        [.684, .239], [.684, .146], [.624, .146], [.624, 0]]);
      for (let i = 0; i < 6; i++) block(.194, .725, 0, .106, .106, .132, turn * i / 6);
      return;
    }

    const h = pawn ? .401 : kind === "B" ? .543 : .61;
    const neck = pawn ? .089 : .108;
    lathe([[.23, r - .105], [.28, r - .152], [h - .054, neck + .005], [h, neck],
      [h + .012, neck + .049], [h + .029, neck + .069], [h + .05, neck + .066], [h + .067, neck + .012], [h + .068, 0]]);
    switch (kind) {
      case "P":
        bead(.558, .163, 0, 0, 20);
        break;
      case "B":
        lathe([[.598, .11], [.628, .164], [.7, .195], [.775, .178], [.848, .131], [.936, .031], [.948, 0]]);
        bead(.954, .053);
        break;
      case "Q":
        lathe([[.67, .116], [.735, .139], [.83, .203], [.853, .201], [.863, .173], [.89, .124], [.919, 0]]);
        for (let i = 0; i < 9; i++) {
          const angle = turn * i / 9;
          const x = Math.cos(angle), z = Math.sin(angle);
          lathe([[.795, .051, .164 * x], [.917, .019, .218 * x]], 10, .183 * z);
          bead(.92, .032, .218 * x, .19 * z, 8);
        }
        bead(.937, .073);
        break;
      case "K":
        lathe([[.663, .115], [.708, .177], [.755, .221], [.79, .21], [.802, .155], [.81, .078], [.81, 0]]);
        block(0, .961, 0, .092, .326, .095);
        block(0, .99, 0, .313, .087, .094);
        break;
    }
  }

  for (const kind of ["P", "R", "N", "B", "Q", "K"] as const) {
    const first = indices.length;
    model(kind);
    ranges.set(kind, { first, count: indices.length - first });
  }
  if (vertices.length / 6 > restart) throw new Error("Too many chess model vertices.");
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices), ranges };
}
