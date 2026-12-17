import { drawClaim, squareName, toFen } from "../../rules/index.ts";
import type { Game, Move } from "../../rules/index.ts";
import type { EngineReply } from "../types.ts";

export type StockfishLimits = Readonly<{ skill: number; milliseconds: number }>;

function uci(move: Move) {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? "");
}

function positionCommand(game: Game) {
  const moves = [];
  let start = game;
  while (start.previous && start.lastMove && start.position.halfmoves > 0) {
    moves.push(uci(start.lastMove));
    start = start.previous;
  }
  // Stockfish uses a fixed-width move counter. Keep arbitrary FEN counters in the app.
  const fen = toFen({ ...start.position, fullmove: 1n });
  return "position fen " + fen + (moves.length ? " moves " + moves.reverse().join(" ") : "");
}

export function startUci(
  game: Game,
  limits: StockfishLimits,
  send: (command: string) => void,
) {
  let phase: "uci" | "ready" | "search" = "uci";
  let score: number | null = null;
  send("uci");

  return (data: unknown): EngineReply | undefined => {
    if (typeof data !== "string") throw new Error("Expected a UCI message.");
    const line = data.trim();
    if (phase === "uci") {
      if (line === "uciok") {
        phase = "ready";
        send("setoption name Skill Level value " + limits.skill);
        send("isready");
      }
      return;
    }
    if (phase === "ready") {
      if (line === "readyok") {
        phase = "search";
        send(positionCommand(game));
        send("go movetime " + limits.milliseconds);
      }
      return;
    }
    if (line.startsWith("info ")) {
      const pv = line.match(/\bmultipv (\d+)/);
      const evaluation = line.match(/\bscore (?:cp|mate) (-?\d+)(?: (upperbound|lowerbound))?/);
      if (evaluation && (!pv || pv[1] === "1")) {
        // A lower bound cannot establish that the position is drawn or worse.
        score = evaluation[2] === "lowerbound" ? null : Number(evaluation[1]);
      }
      return;
    }
    const best = line.match(/^bestmove\s+(\S+)/)?.[1];
    if (!best) return;
    const move = game.moves.find(candidate => uci(candidate) === best);
    if (!move) throw new Error("Illegal Stockfish move: " + best);
    return score !== null && score <= 0 && drawClaim(game) ? { claim: true } : { move };
  };
}
