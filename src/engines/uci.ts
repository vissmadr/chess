import { drawClaim, squareName, toFen } from "../rules/index.ts";
import type { Game, Move } from "../rules/index.ts";
import { searchWorker } from "./search-worker.ts";
import type { EngineReply, EngineSearch } from "./types.ts";

type UciSettings = Readonly<{
  milliseconds: number;
  options: Readonly<Record<string, number>>;
}>;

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
  const fen = toFen({ ...start.position, fullmove: 1n }, start.moves);
  return "position fen " + fen + (moves.length ? " moves " + moves.reverse().join(" ") : "");
}

export function startUci(
  game: Game,
  settings: UciSettings,
  send: (command: string) => void,
) {
  let phase: "uci" | "ready" | "search" = "uci";
  let isDrawOrWorse = false;
  send("uci");

  return (data: unknown): EngineReply | undefined => {
    if (typeof data !== "string") throw new Error("Expected a UCI message.");
    const line = data.trim();
    if (phase === "uci") {
      if (line === "uciok") {
        phase = "ready";
        for (const [name, value] of Object.entries(settings.options)) {
          send(`setoption name ${name} value ${value}`);
        }
        send("isready");
      }
      return;
    }
    if (phase === "ready") {
      if (line === "readyok") {
        phase = "search";
        send(positionCommand(game));
        send("go movetime " + settings.milliseconds);
      }
      return;
    }
    if (line.startsWith("info ")) {
      if (line.startsWith("info string ")) return;
      const pv = line.match(/\bmultipv (\d+)/);
      // Lozza reports bound types in place of the score unit.
      const evaluation = line.match(/\bscore (cp|mate|upperbound|lowerbound) (-?\d+)(?: (upperbound|lowerbound))?/);
      if (evaluation && (!pv || pv[1] === "1")) {
        const [, unit, value, bound] = evaluation;
        const isLowerBound = unit === "lowerbound" || bound === "lowerbound";
        isDrawOrWorse = !isLowerBound && Number(value) <= 0;
      }
      return;
    }
    const best = line.match(/^bestmove\s+(\S+)/)?.[1];
    if (!best) return;
    const move = game.moves.find(candidate => uci(candidate) === best);
    if (!move) throw new Error("Illegal UCI move: " + best);
    return isDrawOrWorse && drawClaim(game) ? { claim: true } : { move };
  };
}

export function createUciSearch(createWorker: () => Worker, settings: UciSettings): EngineSearch {
  return (game, signal) => searchWorker(createWorker, signal, send => startUci(game, settings, send));
}
