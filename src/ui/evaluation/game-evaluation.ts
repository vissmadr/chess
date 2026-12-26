import type { Candidate } from "../../engines/types.ts";
import { bookEvaluation } from "../../openings/index.ts";
import type { OpeningBook } from "../../openings/index.ts";
import { applyMove, findUciMove, notation, pieceAt, startingFen, toFen, uci } from "../../rules/index.ts";
import type { Game, LegalMove } from "../../rules/index.ts";
import { pieceValue } from "../material.ts";
import { chances, scoreText } from "../scores.ts";
import type { Evaluation } from "../scores.ts";

type Quality = "Book" | "Brilliant" | "Great" | "Best" | "Good" | "Inaccuracy" | "Mistake" | "Blunder";

export type EvaluatedPosition = Readonly<{
  score?: string;
  outcomes?: readonly [number, number];
  advantage?: number;
  quality: Quality | undefined;
}>;

type Suggestion = Readonly<{
  label: string;
  quality: "Book" | "Best" | "Good";
}>;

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

function candidateAdvantage(game: Game, evaluation: Evaluation) {
  const [white, black] = chances(game, evaluation);
  return white - black;
}

function gradeBest(game: Game, second: Candidate | undefined, baseline: number, advantage: number): Quality {
  const { previous, lastMove: move } = game;
  if (!previous || !move || !second || game.result || move.promotion) return "Best";

  const direction = previous.position.turn === "white" ? 1 : -1;
  const expected = (value: number) => 50 + direction * value / 2;
  const alternative = expected(candidateAdvantage(previous, second));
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

function bookSuggestions(
  before: Game, played: string | null, book: OpeningBook, order: "score" | "frequency",
): Suggestion[] {
  const rows = book.positions.get(before.key)?.moves ?? [];
  const choices = rows.flatMap(row => row.book ? [{ uci: row.uci, score: row.book.after, mate: false }] : []);
  if (played && !choices.some(choice => choice.uci === played)) throw new Error("Missing opening score for " + played);
  if (order === "score") {
    const direction = before.position.turn === "white" ? 1 : -1;
    choices.sort((a, b) => direction * (b.score - a.score));
  }
  const best = choices[0];
  if (!best) return [];
  const baseline = candidateAdvantage(before, best);
  const suggestions: Suggestion[] = [];
  const limit = played ? 2 : 3;
  for (const choice of choices) {
    if (suggestions.length === limit) break;
    if (choice.uci === played) continue;
    if (order === "score" && gradeLoss(before, candidateAdvantage(before, choice) - baseline) !== "Good") break;
    const move = findUciMove(before, choice.uci);
    if (!move) throw new Error("Illegal opening move " + choice.uci);
    suggestions.push({ label: notation(before, move), quality: "Book" });
  }
  return suggestions;
}

function engineSuggestions(before: Game, played: string | null, candidates: readonly Candidate[]): Suggestion[] {
  const best = candidates[0];
  if (!best) return [];
  const baseline = candidateAdvantage(before, best);
  const suggestions: Suggestion[] = [];
  const limit = played ? 2 : 3;
  // A higher-ranked correction can still help even if only the first choice forces mate.
  let aheadOfPlayed = !!played;
  for (const candidate of candidates) {
    if (suggestions.length === limit) break;
    if (played && uci(candidate.move) === played) {
      aheadOfPlayed = false;
      continue;
    }
    if (!aheadOfPlayed && candidate.mate !== best.mate) continue;
    const quality = candidate === best ? "Best" : gradeLoss(before, candidateAdvantage(before, candidate) - baseline);
    if (quality !== "Best" && quality !== "Good") continue;
    suggestions.push({ label: notation(before, candidate.move), quality });
  }
  return suggestions;
}

export function reviewCards(
  before: Game, move: LegalMove | null, position: EvaluatedPosition,
  candidates: readonly Candidate[], book?: OpeningBook,
) {
  const cards = move ? [{ label: notation(before, move), quality: position.quality }] : [];
  const played = move && uci(move);
  const alternatives = book
    ? bookSuggestions(before, played, book, played ? "score" : "frequency")
    : engineSuggestions(before, played, candidates);
  return [...cards, ...alternatives];
}

export function replyCards(game: Game, candidates: readonly Candidate[], book?: OpeningBook) {
  if (game.result) return [];
  if (book) {
    const replies = bookSuggestions(game, null, book, "score");
    if (replies.length) return replies;
  }
  return engineSuggestions(game, null, candidates);
}

export function reviewSearches(
  line: readonly Game[], cursor: number, pending: ReadonlySet<Game>, running: readonly Game[], limit: number,
) {
  const queue = running.filter(game => pending.has(game));
  const current = line[cursor];
  const before = line[cursor - 1];
  const waitingForRanking = before && pending.has(before);
  let priority = waitingForRanking ? before : current;
  // A search through a forced sequence also finds the replies at its end.
  while (priority?.previous?.moves.length === 1 && pending.has(priority.previous)) priority = priority.previous;
  if (priority && pending.has(priority) && !queue.includes(priority) && queue.length < limit) queue.push(priority);
  for (const game of pending) {
    if (queue.length === limit) break;
    if (game === current && waitingForRanking) continue;
    if (game.previous?.moves.length === 1 && pending.has(game.previous)) continue;
    if (!queue.includes(game)) queue.push(game);
  }
  return queue;
}

// A ranked move already has a score. Its mate distance includes the move just played.
function playedScore(game: Game, candidates: readonly Candidate[]) {
  if (!game.previous || !game.lastMove) throw new Error("Missing move history.");
  const played = uci(game.lastMove);
  const candidate = candidates.find(choice => uci(choice.move) === played);
  const side = game.previous.position.turn === "white" ? 1 : -1;
  if (!candidate?.mate || Math.sign(candidate.score) !== side) return candidate;
  return { ...candidate, score: candidate.score - side };
}

export function atStandardStart(line: readonly Game[], cursor: number) {
  const first = line[0];
  return cursor === 0 && !!first && toFen(first.position) === startingFen;
}

export function reviewLine(line: readonly Game[], results: WeakMap<Game, readonly Candidate[]>, book?: OpeningBook | null) {
  const positions: EvaluatedPosition[] = [];
  const pending = new Set<Game>();
  if (line.length === 1 && atStandardStart(line, 0)) {
    return { positions, pending, lastBook: 0 };
  }
  const opening: number[] = [];
  for (const [index, game] of line.entries()) {
    if (!index) continue;
    const scores = book && bookEvaluation(book, game);
    if (!scores) break;
    if (index === 1) opening.push(scores.before);
    opening.push(scores.after);
  }

  const lastBook = Math.max(0, opening.length - 1);
  const allBook = opening.length === line.length;
  for (const [index, game] of line.entries()) {
    const stored = opening[index];
    let quality: Quality | undefined = index > 0 && stored !== undefined ? "Book" : undefined;
    // Search both sides of the first deviation with the same engine and budget.
    const live = !allBook && index >= lastBook;
    // At a book endpoint search only for replies. Keep the stored graph score.
    const needsReplies = allBook && index === lastBook && !book?.positions.get(game.key)?.moves.some(move => move.book);
    const top = results.get(game)?.[0];
    if ((live || needsReplies) && !game.result && !top) pending.add(game);

    const candidates = index > lastBook && game.previous ? results.get(game.previous) : undefined;
    let best: Evaluation | undefined = live ? top : undefined;
    if (!best && stored !== undefined) best = { score: stored, mate: false };
    if (!best && !game.result && candidates) best = playedScore(game, candidates);
    if (!best && !game.result) {
      positions.push({ quality });
      continue;
    }

    const outcomes = chances(game, best);
    const [white, black] = outcomes;
    const advantage = white - black;
    const baseline = positions.at(-1)?.advantage;
    if (candidates?.[0] && baseline !== undefined) {
      if (!game.previous || !game.lastMove) throw new Error("Missing move history.");
      const isBest = game.result === "Checkmate" || uci(game.lastMove) === uci(candidates[0].move);
      quality = isBest
        ? gradeBest(game, candidates[1], baseline, advantage)
        : gradeLoss(game.previous, advantage - baseline);
    }
    const outcome = game.result === "Checkmate" ? (white ? "1–0" : "0–1") : "½–½";
    positions.push({ score: best ? scoreText(best) : outcome, outcomes, advantage, quality });
  }
  return { positions, pending, lastBook };
}
