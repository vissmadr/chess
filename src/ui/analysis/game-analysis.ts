import type { Candidate } from "../../engines/types.ts";
import { isBookMove } from "../../openings/index.ts";
import type { OpeningBook } from "../../openings/index.ts";
import { applyMove, findUciMove, notation, pieceAt, uci } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import { pieceValue } from "../material.ts";
import { chances, scoreText } from "./scores.ts";

type Quality = "Book" | "Brilliant" | "Great" | "Best" | "Good" | "Inaccuracy" | "Mistake" | "Blunder";

export type AnalyzedPosition = Readonly<{
  score?: string;
  evaluation?: number;
  advantage?: number;
  quality: Quality | undefined;
}>;

type Suggestion = Readonly<{
  label: string;
  quality: "Book" | "Best" | "Good";
}>;

export function moveMark(quality: Quality | undefined) {
  if (quality === "Brilliant") return "!!";
  if (quality === "Great") return "!";
  return "";
}

function valueAt(game: Game, square: number) {
  const piece = pieceAt(game.position.squares, square);
  if (!piece) throw new Error("Missing piece for material comparison.");
  return pieceValue(piece);
}

// The opponent can decline the offer. Test legal captures even off the engine line.
function offersSacrifice(game: Game, square: number, cost: number) {
  if (cost < 2) return false;
  return game.moves.some(reply => {
    if (reply.capture !== square) return false;
    const accepted = applyMove(game, reply);
    if (!accepted) throw new Error("Illegal sacrifice capture.");
    const canRecapture = accepted.moves.some(move => move.capture === reply.to);
    const recovered = canRecapture ? valueAt(accepted, reply.to) : 0;
    return cost - recovered >= 2;
  });
}

function gradeBest(game: Game, second: Candidate | undefined, baseline: number, advantage: number): Quality {
  const { previous, lastMove: move } = game;
  if (!previous || !move || !second || game.result || move.promotion) return "Best";

  const direction = previous.position.turn === "white" ? 1 : -1;
  const expected = (value: number) => 50 + direction * value / 2;
  const [white, black] = chances(previous, second);
  const alternative = expected(white - black);
  const best = expected(baseline);
  const score = Math.min(best, expected(advantage));
  if (score < 40 || best - score >= 5 || alternative >= 80) return "Best";

  const captured = move.capture === undefined ? 0 : valueAt(previous, move.capture);
  const cost = valueAt(previous, move.from) - captured;
  if (offersSacrifice(game, move.to, cost)) return "Brilliant";

  // Routine recaptures and taking equal or more valuable pieces stay Best.
  if (move.capture !== undefined && (move.capture === previous.lastMove?.to || cost <= 0)) return "Best";
  return score - alternative >= 10 ? "Great" : "Best";
}

function gradeLoss(before: Game, change: number) {
  // Expected points give each side half the draw probability.
  const loss = (before.position.turn === "white" ? -change : change) / 2;
  if (loss >= 20) return "Blunder";
  if (loss >= 10) return "Mistake";
  if (loss >= 5) return "Inaccuracy";
  return "Good";
}

// Mate outranks any centipawn score, even when both win estimates round to 100%.
function evaluation(candidate: Candidate) {
  if (candidate.forcedDraw) return 0;
  if (candidate.mate) return candidate.score > 0 ? Infinity : -Infinity;
  return candidate.score;
}

const maxAlternativeLossCp = 30;

export function reviewSuggestions(
  game: Game, position: AnalyzedPosition, candidates: readonly Candidate[], book?: OpeningBook | null,
): Suggestion[] {
  const before = game.previous ?? game;
  if (position.quality === "Book" || (!game.previous && !candidates.length)) {
    const choices = book?.positions.get(before.key)?.moves.filter(row => row.book) ?? [];
    return choices.slice(0, 3).map(row => {
      const move = findUciMove(before, row.uci);
      if (!move) throw new Error("Illegal opening move " + row.uci);
      return { label: notation(before, move), quality: "Book" };
    });
  }

  const best = candidates[0];
  if (!best) return [];
  const { quality, advantage } = position;
  const corrections = quality === "Inaccuracy" || quality === "Mistake" || quality === "Blunder";
  const played = game.lastMove && uci(game.lastMove);
  const direction = before.position.turn === "white" ? 1 : -1;
  const playedValue = position.evaluation;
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
    if (played && playedValue !== undefined && evaluation(candidate) * direction < playedValue * direction - maxAlternativeLossCp) continue;
    const grade = candidate === best ? "Best" : gradeLoss(before, value - baseline);
    if (grade !== "Best" && grade !== "Good") continue;
    if (candidate.mate !== best.mate) continue;
    suggestions.push({ label: notation(before, candidate.move), quality: grade });
  }
  return suggestions;
}

export function reviewCards(
  game: Game, position: AnalyzedPosition, candidates: readonly Candidate[], book?: OpeningBook | null,
) {
  if (!game.previous || !game.lastMove) return reviewSuggestions(game, position, candidates, book);

  const label = notation(game.previous, game.lastMove);
  const played = { label, quality: position.quality };
  if (!played.quality) return [played];

  const alternatives = reviewSuggestions(game, position, candidates, book)
    .filter(option => option.label !== label)
    .slice(0, 2);
  return [played, ...alternatives];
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

  const firstSearch = lastBook > 0 || line.length === 1 ? lastBook + 1 : 0;
  for (const [index, game] of line.entries()) {
    if (index < firstSearch) {
      positions.push({ quality: index ? "Book" : undefined });
      continue;
    }

    let quality: Quality | undefined;
    const best = results.get(game)?.[0];
    if (!best && !game.result) {
      pending.add(game);
      positions.push({ quality });
      continue;
    }

    const [white, black] = chances(game, best);
    const advantage = white - black;
    const before = positions.at(-1);
    if (before?.quality === "Book" && game.previous) {
      // The book has no engine score, so measure the first deviation from equality.
      quality = game.result === "Checkmate" ? "Best" : gradeLoss(game.previous, advantage);
    } else if (before?.advantage !== undefined) {
      const candidates = game.previous && results.get(game.previous);
      if (!game.previous || !game.lastMove || !candidates?.[0]) throw new Error("Missing baseline for move analysis.");
      const isBest = game.result === "Checkmate" || uci(game.lastMove) === uci(candidates[0].move);
      quality = isBest
        ? gradeBest(game, candidates[1], before.advantage, advantage)
        : gradeLoss(game.previous, advantage - before.advantage);
    }
    const outcome = game.result === "Checkmate" ? (white ? "1–0" : "0–1") : "½–½";
    const value = best ? evaluation(best) : game.result === "Checkmate" ? (white ? Infinity : -Infinity) : 0;
    positions.push({ score: best ? scoreText(best) : outcome, evaluation: value, advantage, quality });
  }
  return { positions, pending, lastBook };
}
