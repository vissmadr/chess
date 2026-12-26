import { findUciMove, uci } from "../rules/index.ts";
import type { Game, LegalMove } from "../rules/index.ts";

export type SearchLimits = Readonly<{ milliseconds: number; skill?: number }>;

function positionCommand(game: Game) {
  const moves = [];
  let start = game;
  while (start.previous && start.lastMove && start.position.halfmoves > 0) {
    moves.push(uci(start.lastMove));
    start = start.previous;
  }
  // Lozza ignores move counters. Keep arbitrary fullmove numbers in the app.
  const fen = `${start.key} ${start.position.halfmoves} 1`;
  return "position fen " + fen + (moves.length ? " moves " + moves.reverse().join(" ") : "");
}

export type Evaluation = Readonly<{
  move: string | undefined;
  score: number;
  mate: boolean;
  lowerBound: boolean;
  upperBound: boolean;
}>;

function ranksAhead(line: Evaluation, previous: Evaluation) {
  if (line.mate !== previous.mate) return line.mate ? line.score > 0 : previous.score < 0;
  if (!line.mate || Math.sign(line.score) !== Math.sign(previous.score)) return line.score > previous.score;
  // Prefer a faster win or a longer defense against mate.
  return line.score < previous.score;
}

function createReport(count: number, onComplete?: (report: readonly Evaluation[]) => void) {
  const lines: Evaluation[] = [];
  let interrupted = false;

  function read(line: string) {
    // Lozza reports bound types in place of the score unit.
    const evaluation = line.match(/\bscore (cp|mate|upperbound|lowerbound) (-?\d+)(?: (upperbound|lowerbound))?/);
    if (!evaluation) return;
    const [, unit, value, bound] = evaluation;
    const rank = Number(line.match(/\bmultipv (\d+)/)?.[1] ?? 1);
    // Each new report starts at rank one. After a gap, keep only the trusted prefix.
    if (rank === 1) {
      lines.length = 0;
      interrupted = false;
    }
    if (interrupted) return;
    const entry = {
      move: line.match(/\bpv (\S+)/)?.[1],
      score: Number(value),
      mate: unit === "mate",
      lowerBound: unit === "lowerbound" || bound === "lowerbound",
      upperBound: unit === "upperbound" || bound === "upperbound",
    };
    const previous = lines.at(-1);
    if (rank !== lines.length + 1 || lines.some(other => other.move === entry.move)
      || (previous && (!previous.move || !entry.move || ranksAhead(entry, previous)))) {
      interrupted = true;
      return;
    }
    lines.push(entry);
    if (lines.length === count && entry.move) onComplete?.(lines);
  }

  return { lines, read };
}

export function startSearch<T>(
  game: Game,
  { milliseconds, skill }: SearchLimits,
  rank: number,
  send: (command: string) => void,
  finish: (best: LegalMove, report: readonly Evaluation[]) => T,
  onCompleteReport?: (report: readonly Evaluation[]) => void,
) {
  const report = createReport(rank, onCompleteReport);
  let phase: "uci" | "ready" | "search" = "uci";
  send("uci");

  return (data: unknown): T | undefined => {
    if (typeof data !== "string") throw new Error("Expected a UCI message.");
    const line = data.trim();
    if (phase === "uci") {
      if (line === "uciok") {
        phase = "ready";
        send("setoption name Hash value 4");
        if (skill !== undefined) send("setoption name Skill Level value " + skill);
        if (rank > 1) send("setoption name MultiPV value " + rank);
        send("isready");
      }
      return;
    }
    if (phase === "ready") {
      if (line === "readyok") {
        phase = "search";
        send(positionCommand(game));
        send("go movetime " + milliseconds);
      }
      return;
    }
    if (line.startsWith("info ")) {
      if (!line.startsWith("info string ")) report.read(line);
      return;
    }
    const best = line.match(/^bestmove\s+(\S+)/)?.[1];
    if (!best) return;
    return finish(legalMove(game, best), report.lines);
  };
}

export function legalMove(game: Game, text: string) {
  const move = findUciMove(game, text);
  if (!move) throw new Error("Illegal UCI move: " + text);
  return move;
}
