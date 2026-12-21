import type { Puzzle } from "./puzzles.ts";
import { applyUciMove, createGame, uci } from "./rules/index.ts";
import type { Game } from "./rules/index.ts";

export function puzzleLine(puzzle: Puzzle): readonly [Game, ...Game[]] {
  const [setup, ...moves] = puzzle.moves.split(" ");
  function play(game: Game, text: string) {
    const next = applyUciMove(game, text);
    if (!next) throw new Error(`Invalid move ${text} in puzzle ${puzzle.id}.`);
    return next;
  }

  let game = play(createGame(puzzle.fen), setup ?? "");
  const line: [Game, ...Game[]] = [game];
  for (const move of moves) {
    game = play(game, move);
    line.push(game);
  }
  if (line.length % 2) throw new Error(`Incomplete puzzle ${puzzle.id}.`);
  return line;
}

// A legal detour leaves the solution. Moves after the last answer keep it solved.
export function solutionStep(solution: readonly Game[], played: readonly Game[], cursor: number) {
  const end = Math.min(cursor, solution.length - 1);
  for (let index = 1; index <= end; index++) {
    const game = played[index];
    if (index % 2 === 1 && game?.result === "Checkmate") return solution.length - 1;
    const expected = solution[index]?.lastMove;
    const actual = game?.lastMove;
    if (!expected || !actual || uci(expected) !== uci(actual)) return -1;
  }
  return end;
}
