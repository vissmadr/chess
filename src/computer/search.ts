import { boardSize, pieceAt } from "../board-position.ts";
import type { Piece } from "../board-position.ts";
import { applyMove, drawClaim } from "../rules/game.ts";
import type { Game } from "../rules/game.ts";
import { colorOf } from "../rules/position.ts";
import type { LegalMove } from "../rules/position.ts";

export type Difficulty = "easy" | "normal" | "hard";
export type SearchRequest = { game: Game; difficulty: Difficulty };
export type Reply = { move: LegalMove } | { claim: true };

const limits = {
  easy: { depth: 1, milliseconds: 150 },
  normal: { depth: 3, milliseconds: 550 },
  hard: { depth: 5, milliseconds: 1800 },
} satisfies Record<Difficulty, { depth: number; milliseconds: number }>;
const values: Record<Piece, number> = {
  P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0,
  p: 100, n: 320, b: 330, r: 500, q: 900, k: 0,
};
const mate = 100000;

function value(piece: Piece | null) {
  return piece ? values[piece] : 0;
}

function loneKingPressure(king: number, opponent: number) {
  const file = king % boardSize;
  const row = Math.floor(king / boardSize);
  const distanceFromCenter = Math.abs(file - 3.5) + Math.abs(row - 3.5);
  const kingDistance = Math.max(
    Math.abs(file - opponent % boardSize),
    Math.abs(row - Math.floor(opponent / boardSize)),
  );
  // Drive the lone king to the edge and bring the other king close enough to help.
  return 24 * distanceFromCenter + 14 * (7 - kingDistance);
}

function evaluate(game: Game) {
  let score = 0;
  let whiteKing: number | null = null;
  let blackKing: number | null = null;
  const { squares, turn } = game.position;
  let whiteHasMaterial = false;
  let blackHasMaterial = false;
  for (const [row, rank] of squares.entries()) {
    for (const [file, piece] of rank.entries()) {
      if (!piece) continue;
      if (piece === "K") {
        whiteKing = row * boardSize + file;
        continue;
      }
      if (piece === "k") {
        blackKing = row * boardSize + file;
        continue;
      }
      const isWhite = colorOf(piece) === "white";
      if (isWhite) whiteHasMaterial = true;
      else blackHasMaterial = true;
      const center = 7 - Math.abs(file - 3.5) - Math.abs(row - 3.5);
      const advance = isWhite ? 7 - row : row;
      let points = value(piece);
      switch (piece.toLowerCase()) {
        case "p": points += 6 * advance + 3 * center; break;
        case "n": points += 9 * center; break;
        case "b": points += 5 * center; break;
      }
      score += isWhite ? points : -points;
    }
  }
  if (whiteKing === null || blackKing === null) throw new Error("Cannot evaluate a position without both kings.");
  if (!blackHasMaterial) score += loneKingPressure(blackKing, whiteKing);
  else if (!whiteHasMaterial) score -= loneKingPressure(whiteKing, blackKing);
  else {
    if (whiteKing === 58 || whiteKing === 62) score += 35;
    if (blackKing === 2 || blackKing === 6) score -= 35;
  }
  return turn === "white" ? score : -score;
}

function orderedMoves(game: Game, preferred?: LegalMove) {
  const { squares } = game.position;
  function priority(move: LegalMove) {
    if (move === preferred) return mate;
    let score = move.promotion ? value(move.promotion) : 0;
    if (move.capture !== undefined) {
      score += 10 * value(pieceAt(squares, move.capture)) - value(pieceAt(squares, move.from));
    }
    return score;
  }
  return [...game.moves].sort((a, b) => priority(b) - priority(a));
}

function play(game: Game, move: LegalMove) {
  const next = applyMove(game, move);
  if (!next) throw new Error("Search generated an illegal move.");
  return next;
}

export function createSearchRequest(game: Game, difficulty: Difficulty): SearchRequest {
  // Positions before the last pawn move or capture cannot affect a search.
  const recent: Game[] = [];
  let earlier = game.previous;
  for (let distance = 1; earlier && distance <= game.position.halfmoves; distance++) {
    recent.push(earlier);
    earlier = earlier.previous;
  }
  const previous = recent.reduceRight<Game | null>((previous, snapshot) => ({ ...snapshot, previous }), null);
  return { game: { ...game, previous }, difficulty };
}

export function chooseReply({ game, difficulty }: SearchRequest): Reply {
  const first = game.moves[0];
  if (!first) throw new Error("Cannot search a finished game.");
  const limit = limits[difficulty];
  const deadline = performance.now() + limit.milliseconds;
  let nodes = 0;
  let expired = false;

  function search(current: Game, depth: number, ply: number, alpha: number, beta: number): number {
    if (++nodes % 64 === 0 && performance.now() >= deadline) {
      expired = true;
      return 0;
    }
    if (current.result) return current.result === "Checkmate" ? -mate + ply : 0;
    let best = drawClaim(current) ? 0 : -Infinity;
    // Extend forcing exchanges so a capture followed by a recapture isn't scored as free material.
    if (depth <= -3 || (depth <= 0 && difficulty === "easy")) {
      return Math.max(best, evaluate(current));
    }
    const isQuiescence = depth <= 0 && current.checkedKing === null;
    if (isQuiescence) best = Math.max(best, evaluate(current));
    alpha = Math.max(alpha, best);
    if (alpha >= beta) return best;
    for (const move of orderedMoves(current)) {
      if (isQuiescence && move.capture === undefined && !move.promotion) continue;
      const score = -search(play(current, move), depth - 1, ply + 1, -beta, -alpha);
      if (expired) return 0;
      best = Math.max(best, score);
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }

  const claim = drawClaim(game);
  let reply: Reply = claim ? { claim: true } : { move: first };
  for (let depth = 1; depth <= limit.depth; depth++) {
    let best = claim ? 0 : -Infinity;
    let candidate: Reply = { claim: true };
    for (const move of orderedMoves(game, "move" in reply ? reply.move : undefined)) {
      let score = -search(play(game, move), depth - 1, 1, -Infinity, -best);
      if (expired) return reply;
      if (difficulty === "easy" && score !== 0 && Math.abs(score) < mate / 2) score += Math.random() * 75 - 37.5;
      if (score > best) {
        best = score;
        candidate = { move };
      }
    }
    reply = candidate;
    if (best >= mate - depth) break;
  }
  return reply;
}
