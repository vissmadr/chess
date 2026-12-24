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

export function reviewSuggestions(
  game: Game, position: AnalyzedPosition, candidates: readonly Candidate[], book?: OpeningBook | null,
) {
  const before = game.previous ?? game;
  if (position.quality === "Book" || (!game.previous && !candidates.length)) {
    const rows = book?.positions.get(before.key)?.moves ?? [];
    return rows.filter(row => row.book).slice(0, 3).map(row => {
      const move = findUciMove(before, row.uci);
      if (!move) throw new Error("Illegal opening move " + row.uci);
      return { label: notation(before, move), score: "Book" };
    });
  }

  const moves = betterMoves(game, position, candidates);
  return moves.map(candidate => ({ label: notation(before, candidate.move), score: scoreText(candidate) }));
}

function betterMoves(game: Game, position: AnalyzedPosition, candidates: readonly Candidate[]) {
  const { quality, advantage } = position;
  if (quality !== "Inaccuracy" && quality !== "Mistake" && quality !== "Blunder") return candidates.slice(0, 3);
  if (!game.previous || !game.lastMove || advantage === undefined) throw new Error("Missing move analysis.");

  const played = uci(game.lastMove);
  const direction = game.previous.position.turn === "white" ? 1 : -1;
  const alternatives: Candidate[] = [];
  for (const candidate of candidates) {
    if (uci(candidate.move) === played || alternatives.length === 3) break;
    const [white, black] = chances(game.previous, candidate);
    if ((white - black - advantage) * direction > 0) alternatives.push(candidate);
  }
  return alternatives;
}

export function reviewLine(line: readonly Game[], results: WeakMap<Game, readonly Candidate[]>, book?: OpeningBook | null) {
  const positions: AnalyzedPosition[] = [];
  const pending = new Set<Game>();
  let lastBook = 0;
  let completed = 0;

  // Consecutive moves share a position. A deviation also needs the last book position.
  for (const [index, game] of line.entries()) {
    if (!index) continue;
    if (!game.previous) throw new Error("Missing move history.");
    if (index === lastBook + 1 && book && isBookMove(book, game)) {
      lastBook = index;
      completed++;
      continue;
    }
    const hasBefore = results.has(game.previous);
    const hasAfter = !!game.result || results.has(game);
    if (!hasBefore) pending.add(game.previous);
    if (!hasAfter) pending.add(game);
    if (hasBefore && hasAfter) completed++;
  }
  if (pending.size) return { positions, pending, completed };

  for (const [index, game] of line.entries()) {
    const known = index > 0 && index <= lastBook;
    const best = results.get(game)?.[0];
    if (index < lastBook || lastBook === line.length - 1) {
      positions.push({ quality: known ? "Book" : undefined });
      continue;
    }

    const [white, black] = chances(game, best);
    const advantage = white - black;
    let quality: Quality | undefined;
    if (known) quality = "Book";
    else if (index > 0) {
      const before = positions.at(-1)?.advantage;
      const previous = game.previous && results.get(game.previous)?.[0];
      if (before === undefined || !previous) throw new Error("Missing baseline for move analysis.");
      quality = grade(game, previous, advantage - before);
    }
    const outcome = game.result === "Checkmate" ? (white ? "1–0" : "0–1") : "½–½";
    positions.push({ score: best ? scoreText(best) : outcome, advantage, quality });
  }
  return { positions, pending, completed };
}
