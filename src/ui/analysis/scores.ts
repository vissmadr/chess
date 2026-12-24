import type { Candidate } from "../../engines/types.ts";
import type { Game } from "../../rules/index.ts";

export type Evaluation = Pick<Candidate, "score" | "mate" | "forcedDraw">;

export function scoreText({ score, mate }: Evaluation) {
  const sign = score > 0 ? "+" : score < 0 ? "−" : "";
  return sign + (mate ? "M" + Math.abs(score) : (Math.abs(score) / 100).toFixed(2));
}

export function chances(game: Game, best?: Evaluation): [number, number] {
  if (game.result === "Checkmate") return game.position.turn === "black" ? [100, 0] : [0, 100];
  if (game.result || best?.forcedDraw) return [0, 0];
  if (!best) throw new Error("Missing best move for an unfinished game.");
  if (best.mate) return best.score > 0 ? [100, 0] : [0, 100];

  // Heuristic: each side reaches 50% win probability at a two-pawn advantage.
  const win = (cp: number) => Math.round(100 / (1 + Math.exp((200 - cp) / 140)));
  return [win(best.score), win(-best.score)];
}
