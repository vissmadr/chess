import type { Game } from "../../rules/index.ts";
import { searchWorker } from "../search-worker.ts";
import type { EngineReply, EngineSearch } from "../types.ts";
import { createSearchRequest } from "./search.ts";
import type { SearchLimits } from "./search.ts";

function readReply(game: Game, data: unknown): EngineReply {
  const invalidReply = "The built-in engine returned an invalid reply.";
  if (typeof data !== "object" || data === null) throw new Error(invalidReply);
  if ("claim" in data && data.claim === true) return { claim: true };

  const move = "move" in data ? data.move : null;
  if (typeof move !== "object" || move === null || !("from" in move) || !("to" in move)) {
    throw new Error(invalidReply);
  }
  const promotion = "promotion" in move ? move.promotion : undefined;
  const legal = game.moves.find(candidate =>
    candidate.from === move.from && candidate.to === move.to && candidate.promotion === promotion);
  if (!legal) throw new Error(invalidReply);
  return { move: legal };
}

export function createBuiltInSearch(limits: SearchLimits): EngineSearch {
  return (game, signal) => searchWorker(
    () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" }),
    signal,
    (send) => {
      send(createSearchRequest(game, limits));
      return data => readReply(game, data);
    },
  );
}
