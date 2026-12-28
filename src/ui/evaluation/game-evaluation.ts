import type { Candidate } from "../../engines/types.ts";
import { bookEvaluation } from "../../openings/index.ts";
import type { OpeningBook } from "../../openings/index.ts";
import { applyMove, applyUciMove, claimedDraw, lastMoveText, pieceAt, startingFen, toFen, uci } from "../../rules/index.ts";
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
  quality: Quality;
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

function gradeBest(game: Game, second: Candidate | undefined, baseline: number): Quality {
  const { previous, lastMove: move } = game;
  if (!previous || !move || !second || game.result || move.promotion) return "Best";

  const direction = previous.position.turn === "white" ? 1 : -1;
  const expected = (value: number) => 50 + direction * value / 2;
  const alternative = expected(candidateAdvantage(previous, second));
  const score = expected(baseline);
  if (score < 40 || alternative >= 80) return "Best";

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

// Grade all ranked moves from the same search. A later search describes the new
// board and supplies a missing score only for moves outside that ranking.
function engineGrade(game: Game, candidates: readonly Candidate[], ranked: Candidate | undefined, evaluation?: Evaluation) {
  const best = candidates[0];
  const before = game.previous;
  if (!best || !before) throw new Error("Missing engine ranking or move history.");
  const baseline = candidateAdvantage(before, best);
  if (game.result === "Checkmate" || ranked === best) return gradeBest(game, candidates[1], baseline);
  const [white, black] = chances(game, ranked ?? evaluation);
  return gradeLoss(before, white - black - baseline);
}

function afterMove(game: Game, move: LegalMove) {
  const next = applyMove(game, move);
  if (!next) throw new Error("Illegal evaluation move " + uci(move));
  return next;
}

type BookChoice = Evaluation & { game: Game; uci: string };

function bookCandidates(game: Game, book: OpeningBook) {
  const rows = book.positions.get(game.key)?.moves ?? [];
  const candidates: BookChoice[] = [];
  for (const row of rows) {
    if (!row.book) continue;
    const next = applyUciMove(game, row.uci);
    if (!next?.lastMove) throw new Error("Illegal opening move " + row.uci);
    const scores = bookEvaluation(book, next);
    if (scores) candidates.push({ game: next, uci: row.uci, score: scores.after, mate: false });
  }
  return candidates;
}

function bookSuggestions(
  before: Game, played: string | null, choices: BookChoice[], order: "score" | "frequency",
): Suggestion[] {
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
    suggestions.push({ label: lastMoveText(choice.game), quality: "Book" });
  }
  return suggestions;
}

function engineSuggestions(before: Game, played: string | null, candidates: readonly Candidate[]): Suggestion[] {
  const best = candidates[0];
  if (!best) return [];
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
    const next = afterMove(before, candidate.move);
    const quality = engineGrade(next, candidates, candidate);
    if (quality === "Inaccuracy" || quality === "Mistake" || quality === "Blunder") continue;
    suggestions.push({ label: lastMoveText(next), quality });
  }
  return suggestions;
}

function suggestions(
  game: Game, played: string | null, candidates: readonly Candidate[], book: OpeningBook | undefined,
  order: "score" | "frequency",
) {
  if (game.result) return [];
  const approved = book && bookCandidates(game, book);
  if (approved?.length) return bookSuggestions(game, played, approved, order);
  return engineSuggestions(game, played, candidates);
}

export function reviewCards(
  before: Game, move: LegalMove | null, position: EvaluatedPosition,
  candidates: readonly Candidate[], book?: OpeningBook,
) {
  const cards = move ? [{ label: lastMoveText(afterMove(before, move)), quality: position.quality }] : [];
  const alternatives = suggestions(before, move && uci(move), candidates, book, move ? "score" : "frequency");
  return [...cards, ...alternatives];
}

export function replyCards(game: Game, candidates: readonly Candidate[], book?: OpeningBook) {
  return suggestions(game, null, candidates, book, "score");
}

// Pause only the lines that depend on a failed search. Set order gives the visible line first pick.
export function reviewQueue(visible: ReadonlySet<Game>, background: ReadonlySet<Game> | undefined, failed: WeakSet<Game>) {
  function hasFailure(line: ReadonlySet<Game>) {
    for (const game of line) {
      if (failed.has(game)) return true;
    }
    return false;
  }

  const hasError = hasFailure(visible);
  const pending = hasError ? new Set<Game>() : visible;
  if (!background || hasFailure(background)) return { pending, hasError };
  const combined = new Set(pending);
  for (const game of background) combined.add(game);
  return { pending: combined, hasError };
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
function remainingScore(before: Game, candidate: Candidate) {
  const side = before.position.turn === "white" ? 1 : -1;
  if (!candidate.mate || Math.sign(candidate.score) !== side) return candidate;
  return { ...candidate, score: candidate.score - side };
}

export function isStandardStart(game: Game | undefined) {
  return !!game && toFen(game.position) === startingFen;
}

// Stockfish 16 at depth 50, Chess960 Yearbook 2025, p. 18 (position 518).
// Keep the display stable while reviewLine grades with the selected engine.
export function startingEvaluation(game: Game | undefined): EvaluatedPosition | undefined {
  if (!game || !isStandardStart(game)) return;
  const evaluation = { score: 21, mate: false };
  const outcomes = chances(game, evaluation);
  return { quality: undefined, score: scoreText(evaluation), outcomes, advantage: outcomes[0] - outcomes[1] };
}

export function reviewLine(line: readonly Game[], results: WeakMap<Game, readonly Candidate[]>, book?: OpeningBook | null) {
  const positions: EvaluatedPosition[] = [];
  const pending = new Set<Game>();
  const last = line.length - 1;
  if (last === 0 && isStandardStart(line[0])) return { positions, pending };

  // Each entry describes the move into this snapshot. The first snapshot may have
  // a setup move from outside the displayed line.
  // A draw claim replaces the last snapshot without changing the move that led to it.
  const end = line[last];
  const beforeClaim = end && claimedDraw(end) && end.previous && end.lastMove
    ? afterMove(end.previous, end.lastMove) : undefined;
  const moves = line.map((game, index) => {
    if (!index || !book) return null;
    return bookEvaluation(book, index === last && beforeClaim ? beforeClaim : game);
  });
  let previousScore: Evaluation | undefined;
  for (const [index, game] of line.entries()) {
    const incoming = moves[index];
    const outgoing = moves[index + 1];
    let quality: Quality | undefined = incoming ? "Book" : undefined;
    const stored = index === 0 ? outgoing?.before : incoming?.after;

    // A search for replies alone must not replace the stored score at the end of a book line.
    const live = stored === undefined || (index < last && !outgoing);
    const top = results.get(game)?.[0];
    if (!game.result && !top) {
      if (live || (index === last && book && !bookCandidates(game, book).length)) pending.add(game);
    }

    const candidates = index > 0 && !incoming && game.previous ? results.get(game.previous) : undefined;
    const played = candidates && game.lastMove && uci(game.lastMove);
    const ranked = candidates?.find(choice => uci(choice.move) === played);
    let best: Evaluation | undefined = live ? top : undefined;
    if (!game.result && !best && stored !== undefined) best = { score: stored, mate: false };
    if (!game.result && ranked && game.previous && !best?.mate && !best?.forcedDraw) {
      // A first choice loses nothing. Keep the displayed advantage across best
      // replies even when successive searches disagree about the baseline.
      const keepAdvantage = ranked === candidates?.[0] && !ranked.mate && !ranked.forcedDraw
        && previousScore && !previousScore.mate && !previousScore.forcedDraw;
      best = keepAdvantage ? previousScore : remainingScore(game.previous, ranked);
    }
    previousScore = best;
    if (!best && !game.result) {
      positions.push({ quality });
      continue;
    }

    const outcomes = chances(game, best);
    const [white, black] = outcomes;
    const advantage = white - black;
    if (candidates?.length) {
      const playedGame = index === last && beforeClaim && ranked ? beforeClaim : game;
      quality = engineGrade(playedGame, candidates, ranked, best);
    }
    const outcome = game.result === "Checkmate" ? (white ? "1–0" : "0–1") : "½–½";
    positions.push({ score: best ? scoreText(best) : outcome, outcomes, advantage, quality });
  }
  return { positions, pending };
}
