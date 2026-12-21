import { openProgress } from "../server/progress.ts";

export function database(t) {
  const db = openProgress();
  t.after(() => db.close());
  return db;
}

export function clean(puzzleId = "abc01") {
  return {
    id: crypto.randomUUID(), kind: "puzzle", side: "black", rating: 1100, puzzleId,
    hinted: false, mistaken: false, solved: true, elapsedMs: 12000,
  };
}

export function drillResult() {
  return { id: crypto.randomUUID(), kind: "drill", name: "Rook", position: 0, side: "white" };
}

export function coordinateResult() {
  return { id: crypto.randomUUID(), kind: "coordinates", side: "black", elapsedMs: 12000, correct: 7, missed: 1 };
}

export function day(number) {
  return new Date(2026, 0, number, 12).getTime() / 1000;
}
