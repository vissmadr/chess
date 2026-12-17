import { applyMove, drawClaim, pieceAt, toFen, uci } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { searchWorker } from "./search-worker.ts";
import type { EngineReply, EngineSearch } from "./types.ts";

export type Difficulty = Readonly<{
  milliseconds: number;
  depth?: number;
  variation?: Readonly<{ chance: number; lines: number }>;
}>;

function positionCommand(game: Game) {
  const moves = [];
  let start = game;
  while (start.previous && start.lastMove && start.position.halfmoves > 0) {
    moves.push(uci(start.lastMove));
    start = start.previous;
  }
  // Lozza ignores move counters. Keep arbitrary fullmove numbers in the app.
  const fen = toFen({ ...start.position, fullmove: 1n }, start.moves);
  return "position fen " + fen + (moves.length ? " moves " + moves.reverse().join(" ") : "");
}

function resetMoves(game: Game) {
  // At 98 halfmoves the opponent might claim by announcing their next move.
  if (game.position.halfmoves < 98) return [];
  return game.moves.filter(move =>
    move.capture !== undefined || pieceAt(game.position.squares, move.from)?.toLowerCase() === "p"
  ).map(uci);
}

function chooseRank(game: Game, variation: Difficulty["variation"], random: () => number) {
  if (!variation || game.moves.length < 2 || random() >= variation.chance) return 1;
  const lines = Math.min(variation.lines, game.moves.length);
  return 2 + Math.floor(random() * (lines - 1));
}

type Evaluation = Readonly<{
  move: string | undefined;
  score: number;
  mate: boolean;
  lowerBound: boolean;
}>;

function readEvaluation(line: string, report: Evaluation[]) {
  // Lozza reports bound types in place of the score unit.
  const evaluation = line.match(/\bscore (cp|mate|upperbound|lowerbound) (-?\d+)(?: (upperbound|lowerbound))?/);
  if (!evaluation) return;
  const [, unit, value, bound] = evaluation;
  const rank = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1);
  // Lozza repeats the whole list after each new line it finds.
  if (rank === 1) report.length = 0;
  report[rank - 1] = {
    move: line.match(/\bpv (\S+)/)?.[1],
    score: Number(value),
    mate: unit === "mate",
    lowerBound: unit === "lowerbound" || bound === "lowerbound",
  };
}

function selectAlternative(report: readonly Evaluation[], rank: number, resets: readonly string[]) {
  const best = report[0];
  if (!best || (best.mate && best.score === 1)) return;
  if (resets.length) {
    return report.find(line => line?.move && line.score > 0 && resets.includes(line.move))?.move;
  }
  if (rank === 1 || (best.mate && best.score > 0)) return;
  const candidate = report[rank - 1];
  if (!candidate?.move || candidate.mate) return;

  // A partial iteration can include older moves in the unsearched ranks.
  const seen = new Set<string>();
  for (let index = 0; index < rank; index++) {
    const line = report[index];
    if (!line?.move || seen.has(line.move)) return;
    if (line.mate ? line.score < 0 : line.score < candidate.score) return;
    seen.add(line.move);
  }
  return candidate.move;
}

export function startLozza(
  game: Game,
  difficulty: Difficulty,
  send: (command: string) => void,
  random = Math.random,
) {
  const { variation, depth, milliseconds } = difficulty;
  const resets = resetMoves(game);
  // Pick a rank up front so most searches only need one line.
  const rank = resets.length ? Math.min(12, game.moves.length) : chooseRank(game, variation, random);
  const report: Evaluation[] = [];
  let phase: "uci" | "ready" | "search" = "uci";
  send("uci");

  return (data: unknown): EngineReply | undefined => {
    if (typeof data !== "string") throw new Error("Expected a UCI message.");
    const line = data.trim();
    if (phase === "uci") {
      if (line === "uciok") {
        phase = "ready";
        send("setoption name Hash value 4");
        if (rank > 1) send("setoption name MultiPV value " + rank);
        send("isready");
      }
      return;
    }
    if (phase === "ready") {
      if (line === "readyok") {
        phase = "search";
        send(positionCommand(game));
        send("go movetime " + milliseconds + (depth ? " depth " + depth : ""));
      }
      return;
    }
    if (line.startsWith("info ")) {
      if (!line.startsWith("info string ")) readEvaluation(line, report);
      return;
    }
    const best = line.match(/^bestmove\s+(\S+)/)?.[1];
    if (!best) return;
    const move = legalMove(game, best);
    // Lozza checks its fifty-move cutoff before checkmate in the search tree.
    if (game.position.halfmoves >= 99) {
      const mate = game.moves.find(candidate => applyMove(game, candidate)?.result === "Checkmate");
      if (mate) return { move: mate };
    }
    const primary = report[0];
    if (primary && !primary.lowerBound && primary.score <= 0 && drawClaim(game)) return { claim: true };
    const alternative = selectAlternative(report, rank, resets);
    return { move: alternative ? legalMove(game, alternative) : move };
  };
}

function legalMove(game: Game, text: string) {
  const move = game.moves.find(candidate => uci(candidate) === text);
  if (!move) throw new Error("Illegal UCI move: " + text);
  return move;
}

export function createLozzaSearch(directory: string, difficulty: Difficulty): EngineSearch {
  return (game, signal) => searchWorker(
    () => new Worker(directory + "lozza12_256.js"),
    signal,
    send => startLozza(game, difficulty, send),
  );
}
