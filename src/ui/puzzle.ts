import { applyMove, createGame, uci } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";

export function puzzleLine(puzzle: { id: string; fen: string; moves: string }) {
  const line: Game[] = [];
  let game = createGame(puzzle.fen);
  for (const text of puzzle.moves.split(" ")) {
    const move = game.moves.find(candidate => uci(candidate) === text);
    const next = move && applyMove(game, move);
    if (!next) throw new Error(`Invalid move ${text} in puzzle ${puzzle.id}.`);
    line.push(next);
    game = next;
  }
  if (!line.length || line.length % 2) throw new Error(`Incomplete puzzle ${puzzle.id}.`);
  return line;
}
