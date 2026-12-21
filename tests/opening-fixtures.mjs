import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { readOpeningBook } from "../src/openings/index.ts";
import { createTrainingLine } from "../src/openings/training.ts";
import { createGame, uci } from "../src/rules/index.ts";

const load = name => JSON.parse(readFileSync("public/openings/" + name + ".json", "utf8"));
export const book = readOpeningBook(load("lines"), load("positions"));
export const start = createGame();

export function trainingStep(side, game, atEnd = true, random) {
  return createTrainingLine(side, [], random).step(book, game, atEnd);
}

export function choices(game, side) {
  const step = trainingStep(side, game);
  assert.equal(step.status, "play");
  return step.moves.map(uci);
}
