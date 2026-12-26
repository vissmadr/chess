import type { EndgameReply, EndgameSearch } from "../engines/types.ts";
import { drawClaim } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";
import { drillPosition, drillResult, heldDraw } from "./drills.ts";
import type { DrillSession } from "./drills.ts";

export type EarlyFinish =
  | { board: Game; result: "Complete" }
  | { board: Game; result: "Try again"; reply: Game };

async function missedGoal(
  selection: DrillSession, board: Game, reply: EndgameReply, search: EndgameSearch, signal: AbortSignal,
) {
  const defending = drillPosition(selection).goal === "Draw or win";
  const outcome = drillResult(selection, reply.next);
  if (outcome) return outcome === "Try again";
  if (defending && drawClaim(reply.next)) return false;
  if (reply.forcedWin) return true;
  if (!defending && drawClaim(board)) return true;

  const before = board.previous;
  if (!before || !board.lastMove || before.moves.length === 1 || reply.scoreCp === undefined) return false;

  // A large Black advantage suggests a loss. Near equality also matters when White needs a win.
  const losing = reply.scoreCp >= 400;
  if (!losing && (defending || reply.scoreCp < -25)) return false;

  // Confirm the swing against an alternative from the original position.
  const alternative = await search(before, signal);
  if (alternative.next.result) return drillResult(selection, alternative.next) === "Complete";
  if (alternative.next.key === board.key || alternative.forcedLoss) return false;
  if (alternative.forcedWin) return true;
  // The catalog verifies the starting outcome even if the timed search switches
  // best moves and has no matching score for the alternative.
  if (alternative.scoreCp === undefined) return before.previous === null;
  return losing ? alternative.scoreCp >= -200 : alternative.scoreCp >= 250;
}

export async function drillReply(
  selection: DrillSession, board: Game, search: EndgameSearch, signal: AbortSignal,
): Promise<Game | EarlyFinish> {
  const reply = await search(board, signal);
  signal.throwIfAborted();
  if (await missedGoal(selection, board, reply, search, signal)) {
    return { board, result: "Try again", reply: reply.next };
  }
  if (heldDraw(selection, board, reply.next, reply.scoreCp)
    || (reply.forcedLoss && drillResult(selection, board, true) === "Complete")) {
    return { board, result: "Complete" };
  }
  return reply.next;
}
