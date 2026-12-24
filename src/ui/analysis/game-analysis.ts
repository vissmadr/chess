import type { Candidate } from "../../engines/types.ts";
import { isBookMove } from "../../openings/index.ts";
import type { OpeningBook } from "../../openings/index.ts";
import { findUciMove, notation, uci } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import { chances, scoreText } from "./scores.ts";

type Quality = "Book" | "Best" | "Good" | "Inaccuracy" | "Mistake" | "Blunder";

export type AnalyzedPosition = Readonly<{
  score?: string;
  advantage?: number;
  quality: Quality | undefined;
}>;

type Suggestion = Readonly<{
  label: string;
  score: string;
  quality: "Book" | "Best" | "Good";
}>;

function gradeLoss(before: Game, change: number) {
  // Expected points give each side half the draw probability.
  const loss = (before.position.turn === "white" ? -change : change) / 2;
  if (loss >= 20) return "Blunder";
  if (loss >= 10) return "Mistake";
  if (loss >= 5) return "Inaccuracy";
  return "Good";
}

export function reviewSuggestions(
  game: Game, position: AnalyzedPosition, candidates: readonly Candidate[], book?: OpeningBook | null,
): Suggestion[] {
  const before = game.previous ?? game;
  if (position.quality === "Book" || (!game.previous && !candidates.length)) {
    const rows = book?.positions.get(before.key)?.moves ?? [];
    return rows.filter(row => row.book).slice(0, 3).map(row => {
      const move = findUciMove(before, row.uci);
      if (!move) throw new Error("Illegal opening move " + row.uci);
      return { label: notation(before, move), score: "Book", quality: "Book" };
    });
  }

  const best = candidates[0];
  if (!best) return [];
  const { quality, advantage } = position;
  const corrections = quality === "Inaccuracy" || quality === "Mistake" || quality === "Blunder";
  const played = game.lastMove && uci(game.lastMove);
  const [bestWhite, bestBlack] = chances(before, best);
  const baseline = bestWhite - bestBlack;
  const suggestions: Suggestion[] = [];
  for (const candidate of candidates) {
    if (suggestions.length === 3) break;
    const [white, black] = chances(before, candidate);
    const value = white - black;
    if (corrections) {
      if (!played || advantage === undefined) throw new Error("Missing move analysis.");
      if (uci(candidate.move) === played) break;
      if (before.position.turn === "white" ? value <= advantage : value >= advantage) continue;
    }
    const grade = candidate === best ? "Best" : gradeLoss(before, value - baseline);
    if (grade !== "Best" && grade !== "Good") continue;
    if (candidate.mate !== best.mate) continue;
    suggestions.push({ label: notation(before, candidate.move), score: scoreText(candidate), quality: grade });
  }
  return suggestions;
}

export function reviewLine(line: readonly Game[], results: WeakMap<Game, readonly Candidate[]>, book?: OpeningBook | null) {
  const positions: AnalyzedPosition[] = [];
  const pending = new Set<Game>();
  let lastBook = 0;

  for (const [index, game] of line.entries()) {
    if (!index) continue;
    if (!book || !isBookMove(book, game)) break;
    lastBook = index;
  }

  // The last book position supplies the baseline for the first engine grade.
  for (const [index, game] of line.entries()) {
    let quality: Quality | undefined = index > 0 && index <= lastBook ? "Book" : undefined;
    if (index < lastBook || lastBook === line.length - 1) {
      positions.push({ quality });
      continue;
    }

    const best = results.get(game)?.[0];
    if (!best && !game.result) {
      pending.add(game);
      positions.push({ quality });
      continue;
    }

    const [white, black] = chances(game, best);
    const advantage = white - black;
    const before = positions.at(-1)?.advantage;
    if (index > lastBook && before !== undefined) {
      const previous = game.previous && results.get(game.previous)?.[0];
      if (!game.previous || !game.lastMove || !previous) throw new Error("Missing baseline for move analysis.");
      const isBest = game.result === "Checkmate" || uci(game.lastMove) === uci(previous.move);
      quality = isBest ? "Best" : gradeLoss(game.previous, advantage - before);
    }
    const outcome = game.result === "Checkmate" ? (white ? "1–0" : "0–1") : "½–½";
    positions.push({ score: best ? scoreText(best) : outcome, advantage, quality });
  }
  return { positions, pending, lastBook };
}
