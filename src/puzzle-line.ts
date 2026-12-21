import type { Puzzle } from "./puzzles.ts";
import { applyMove, createGame, findUciMove, uci } from "./rules/index.ts";
import type { Game } from "./rules/index.ts";

export function puzzleLine(puzzle: Puzzle) {
  const line: Game[] = [];
  let game = createGame(puzzle.fen);
  for (const text of puzzle.moves.split(" ")) {
    const move = findUciMove(game, text);
    const next = move && applyMove(game, move);
    if (!next) throw new Error(`Invalid move ${text} in puzzle ${puzzle.id}.`);
    line.push(next);
    game = next;
  }
  if (!line.length || line.length % 2) throw new Error(`Incomplete puzzle ${puzzle.id}.`);
  return line;
}

// A legal detour leaves the solution. Moves after the last answer keep it solved.
export function solutionStep(solution: readonly Game[], played: readonly Game[], cursor: number) {
  const end = Math.min(cursor, solution.length - 1);
  for (let index = 1; index <= end; index++) {
    const expected = solution[index]?.lastMove;
    const actual = played[index]?.lastMove;
    if (!expected || !actual || uci(expected) !== uci(actual)) return -1;
  }
  return end;
}
