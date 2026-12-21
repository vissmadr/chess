import type { Candidate } from "../../engines/types.ts";
import { isBookMove } from "../../openings/index.ts";
import type { OpeningBook } from "../../openings/index.ts";
import { uci } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import { chances, scoreText } from "./scores.ts";

type Quality = "Book" | "Best" | "Good" | "Inaccuracy" | "Mistake" | "Blunder";

export type AnalyzedPosition = Readonly<{
  score?: string;
  advantage?: number;
  quality: Quality | undefined;
}>;

function grade(game: Game, best: Candidate, change: number): Quality {
  if (!game.previous || !game.lastMove) throw new Error("Missing move to grade.");
  if (game.result === "Checkmate" || uci(game.lastMove) === uci(best.move)) return "Best";

  // Expected points give each side half the draw probability.
  const loss = (game.previous.position.turn === "white" ? -change : change) / 2;
  if (loss >= 20) return "Blunder";
  if (loss >= 10) return "Mistake";
  if (loss >= 5) return "Inaccuracy";
  return "Good";
}

export function reviewLine(line: readonly Game[], results: WeakMap<Game, Candidate>, book?: OpeningBook | null) {
  const positions: AnalyzedPosition[] = [];
  let next: Game | undefined;
  function inBook(game: Game | undefined) {
    return !!(book && game && isBookMove(book, game));
  }

  for (const [index, game] of line.entries()) {
    const known = index > 0 && inBook(game);
    const best = results.get(game);
    if (!best && !game.result) {
      const following = line[index + 1];
      // Skipping a search leaves a gap in the graph. A deviation still needs a real baseline.
      const nextInBook = inBook(following);
      if (known || (index === 0 && nextInBook)) {
        positions.push({ quality: known ? "Book" : undefined });
        if (!following || nextInBook) continue;
      }
      next = game;
      break;
    }

    const [white, black] = chances(game, best);
    const advantage = white - black;
    let quality: Quality | undefined;
    if (known) quality = "Book";
    else if (index > 0) {
      const before = positions.at(-1)?.advantage;
      const previous = game.previous && results.get(game.previous);
      if (before === undefined || !previous) throw new Error("Missing baseline for move analysis.");
      quality = grade(game, previous, advantage - before);
    }
    const outcome = game.result === "Checkmate" ? (white ? "1–0" : "0–1") : "½–½";
    positions.push({ score: best ? scoreText(best) : outcome, advantage, quality });
  }
  return { positions, next, completed: Math.max(0, positions.length - 1) };
}
