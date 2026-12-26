const pieces = [
  ["P", .275], ["R", .323], ["N", .323], ["B", .323], ["Q", .352], ["K", .361],
] as const;

// Six index counts, then interleaved position/normal triples and a shared triangle index buffer.
export function readModels(data: ArrayBuffer) {
  const counts = new Uint16Array(data, 0, pieces.length);
  const ranges = new Map<string, { first: number; count: number; radius: number }>();
  let first = 0;
  for (const [i, [kind, radius]] of pieces.entries()) {
    const count = counts[i];
    if (!count || count % 3) throw new Error("Invalid triangle count for " + kind);
    ranges.set(kind, { first, count, radius });
    first += count;
  }
  const offset = data.byteLength - first * 2;
  const bytes = offset - counts.byteLength;
  if (bytes <= 0 || bytes % 12) throw new Error("Invalid chess model data.");
  const vertices = new Int16Array(data, counts.byteLength, bytes / 2);
  const indices = new Uint16Array(data, offset);
  if (indices.some(index => index >= vertices.length / 6)) throw new Error("Invalid chess model vertex index.");
  return { vertices, indices, ranges };
}
