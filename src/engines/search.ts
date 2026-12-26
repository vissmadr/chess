import { applyMove, claimDraw, drawClaim, resetsHalfmoveClock, uci } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { legalMove, startSearch } from "./uci.ts";
import type { Evaluation, SearchLimits } from "./uci.ts";
import { searchWorker } from "./search-worker.ts";
import type { Evaluate, Candidate, EndgameSearch, EngineReply, EngineSearch } from "./types.ts";

export type Difficulty = SearchLimits & Readonly<{
  variation?: Readonly<{ chance: number; lines: number; maxLossCp: number }>;
}>;

function resetMoves(game: Game) {
  // At 98 halfmoves the opponent might claim by announcing their next move.
  if (game.position.halfmoves < 98) return [];
  return game.moves.filter(move => resetsHalfmoveClock(game.position, move)).map(uci);
}

function chooseRank(game: Game, variation: Difficulty["variation"], random: () => number) {
  if (!variation || game.moves.length < 2 || random() >= variation.chance) return 1;
  const lines = Math.min(variation.lines, game.moves.length);
  return 2 + Math.floor(random() * (lines - 1));
}

function winningReset(report: readonly Evaluation[], resets: readonly string[]) {
  return report.find(line => line.move && line.score > 0 && resets.includes(line.move))?.move;
}

function selectAlternative(report: readonly Evaluation[], rank: number, variation: Difficulty["variation"]) {
  const best = report[0];
  if (!best || !variation || rank === 1 || best.mate) return;
  const candidate = report[rank - 1];
  if (!candidate || candidate.mate || best.score - candidate.score > variation.maxLossCp) return;
  return candidate.move;
}

function shouldClaim(game: Game, primary: Evaluation | undefined) {
  return primary && !primary.lowerBound && primary.score <= 0 && drawClaim(game);
}

// Lozza checks its fifty-move cutoff before checkmate in the search tree.
function mateBeforeClaim(game: Game) {
  if (game.position.halfmoves < 99) return;
  return game.moves.find(candidate => applyMove(game, candidate)?.result === "Checkmate");
}

export function startPlay(
  game: Game,
  difficulty: Difficulty,
  send: (command: string) => void,
  random = Math.random,
) {
  const { variation } = difficulty;
  // Stockfish accounts for the clock and chooses its own move at reduced skill.
  const resets = difficulty.skill === undefined ? resetMoves(game) : [];
  // Pick a rank up front so most searches only need one line.
  const rank = resets.length ? Math.min(12, game.moves.length) : chooseRank(game, variation, random);
  // A partial final iteration can omit a winning reset from the last complete report.
  let lastReset: string | undefined;
  function rememberReset(report: readonly Evaluation[]) {
    lastReset = winningReset(report, resets);
  }

  return startSearch<EngineReply>(game, difficulty, rank, send, (move, report) => {
    const mate = mateBeforeClaim(game);
    if (mate) return { move: mate };
    const best = report[0];
    if (best?.mate && best.score === 1) return { move };
    if (shouldClaim(game, best)) return { claim: true };
    if (resets.length) {
      const last = report.at(-1);
      const reset = winningReset(report, resets) ?? (last && last.score > 0 ? lastReset : undefined);
      return { move: reset ? legalMove(game, reset) : move };
    }
    const alternative = selectAlternative(report, rank, variation);
    return { move: alternative ? legalMove(game, alternative) : move };
  }, resets.length ? rememberReset : undefined);
}

// Search one line without Play's variation or alternative move selection.
export function createBestMoveSearch(createWorker: () => Worker, limits: SearchLimits): EndgameSearch {
  return (game, signal) => {
    // A timed search can end halfway through a new depth with only a score bound.
    let exact: Evaluation | undefined;
    return searchWorker(createWorker, signal, send => startSearch(game, limits, 1, send, (move, report) => {
      const mate = mateBeforeClaim(game);
      const claim = !mate && shouldClaim(game, report[0]);
      const next = claim ? claimDraw(game) : applyMove(game, mate ?? move);
      if (!next) throw new Error("Illegal endgame reply.");
      const score = !next.result && exact?.move === uci(move) ? exact : undefined;
      return {
        next,
        forcedLoss: !!score?.mate && score.score < 0,
        forcedWin: !!score?.mate && score.score > 0,
        scoreCp: score?.mate ? undefined : score?.score,
      };
    }, ([best]) => {
      if (best && !best.lowerBound && !best.upperBound) exact = best;
    }));
  };
}

export function createPlaySearch(createWorker: () => Worker, difficulty: Difficulty): EngineSearch {
  return (game, signal) => searchWorker(
    createWorker,
    signal,
    send => startPlay(game, difficulty, send),
  );
}

export function startEvaluation(game: Game, milliseconds: number, send: (command: string) => void) {
  const count = Math.min(3, game.moves.length);
  return startSearch(game, { milliseconds }, count, send, (best, report) => {
    const candidates: Candidate[] = [];
    for (const line of report) {
      if (!line.move) break;
      const move = legalMove(game, line.move);
      const score = game.position.turn === "white" ? line.score : -line.score;
      candidates.push({ move, score, mate: line.mate });
    }
    if (candidates[0]?.move !== best) throw new Error("Missing evaluation for the best move.");
    return candidates;
  });
}

export function createEvaluation(createWorker: () => Worker): Evaluate {
  // A forced position has exactly one successor, even when play creates a new snapshot for it.
  const continuations = new WeakMap<Game, { next: Game; milliseconds: number; replies: readonly Candidate[] }>();
  return async function evaluate(game, milliseconds, signal): Promise<readonly Candidate[]> {
    signal.throwIfAborted();
    const cached = game.previous && continuations.get(game.previous);
    if (cached && cached.milliseconds === milliseconds && !game.result) {
      const further = continuations.get(cached.next);
      if (further) continuations.set(game, further);
      return cached.replies.map(reply => ({ ...reply, move: legalMove(game, uci(reply.move)) }));
    }
    const forced = game.moves.length === 1 ? game.moves[0] : undefined;
    if (!forced) {
      return searchWorker(
        createWorker,
        signal,
        send => startEvaluation(game, milliseconds, send),
      );
    }

    // Lozza stops at depth one with a single legal move. Search past it.
    const next = applyMove(game, forced);
    if (!next) throw new Error("Cannot apply the only legal move.");
    const side = game.position.turn === "white" ? 1 : -1;
    if (next.result === "Checkmate") return [{ move: forced, score: side, mate: true }];
    if (next.result) return [{ move: forced, score: 0, mate: false, forcedDraw: true }];
    const replies = await evaluate(next, milliseconds, signal);
    const best = replies[0];
    if (!best) throw new Error("Missing evaluation after a forced move.");
    continuations.set(game, { next, milliseconds, replies });
    const winningMove = best.mate && Math.sign(best.score) === side;
    return [{ ...best, move: forced, score: winningMove ? best.score + side : best.score }];
  };
}
