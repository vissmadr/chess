import { applyMove, colorOf, isAttacked, lastMoveText, notation, pieceAt, uci } from "../../rules/index.ts";
import type { Game } from "../../rules/index.ts";
import type { Exercise, Scores, Selection } from "./analysis-report.ts";

export function phaseOf(game: Game): "Opening" | "Middlegame" | "Endgame" {
  const pieces = game.position.squares.flat().filter(piece => piece && !/[pPkK]/.test(piece));
  if (pieces.length <= 4) return "Endgame";
  return game.position.fullmove <= 10n ? "Opening" : "Middlegame";
}

type Pattern = {
  label: string;
  detail: string;
  opportunities: Set<Selection>;
  examples: Exercise[];
};

function openingPressure(game: Game) {
  const { previous, lastMove: move, position } = game;
  if (!move || !previous) return [];
  const labels = new Set<string>();
  if (game.checkedKing !== null) labels.add("Answering a check");
  if (move.capture !== undefined) labels.add("After a capture");
  const piece = pieceAt(position.squares, move.to)?.toUpperCase();
  if (piece === "Q") labels.add("After a queen move");
  const white = position.turn === "white";
  if (piece === "P" && (white ? move.to >= 32 : move.to < 32)) labels.add("Advanced enemy pawn");

  const opponent = previous.position.turn;
  const names = { N: "Knight", B: "Bishop", R: "Rook", Q: "Queen" };
  for (const [square, target] of position.squares.flat().entries()) {
    if (!target || colorOf(target) !== position.turn) continue;
    const kind = target.toUpperCase();
    if (kind === "K" || (kind === "P" && square !== (white ? 53 : 13))) continue;
    if (isAttacked(previous.position.squares, square, opponent)
      || !isAttacked(position.squares, square, opponent)) continue;
    if (kind === "P") labels.add(white ? "Pressure on f2" : "Pressure on f7");
    if (kind === "N" || kind === "B" || kind === "R" || kind === "Q") labels.add(names[kind] + " under attack");
  }
  return labels;
}

export function recurringPatterns(moves: Map<Game, Selection>, exercises: Exercise[], scores: Scores) {
  const groups = new Map<string, Pattern>();
  const misses = new Map(exercises.map(item => [item.game, item]));
  for (const [next, source] of moves) {
    const game = next.previous;
    const played = next.lastMove;
    if (!game || !played) throw new Error("Missing analysis move.");
    const best = scores.get(game)?.[0];
    if (!best) throw new Error("Missing pattern evaluation.");
    const miss = misses.get(game);
    const color = source.side === "white" ? "White" : "Black";
    const choice = notation(game, best.move);
    const previous = lastMoveText(game);
    const actual = notation(game, played);

    function track(key: string, label: string, detail: string, threshold = 5) {
      let group = groups.get(key);
      if (!group) {
        group = { label, detail, opportunities: new Set(), examples: [] };
        groups.set(key, group);
      }
      group.opportunities.add(source);
      if (miss && miss.loss >= threshold) group.examples.push(miss);
    }

    const phase = phaseOf(game);
    const number = game.position.fullmove + (source.side === "white" ? "." : "…");
    track("position " + game.key, "Same position · " + number + choice,
      color + " · " + (previous ? "after " + previous : "initial"), phase === "Opening" ? 5 : 10);
    if (phase === "Opening") {
      const detail = "Opening · " + color;
      track(color + " best " + uci(best.move), "Missed " + choice, detail);
      track(color + " played " + uci(played), "Played " + actual, detail);
      if (previous) track(color + " reply " + previous, "Responding to " + previous, detail);
      for (const pressure of openingPressure(game)) track("pressure " + pressure, pressure, "Opening");
      continue;
    }

    const reply = scores.get(next)?.[0]?.move;
    const continuation = applyMove(game, best.move);
    if (!continuation) throw new Error("Invalid engine choice.");
    function tactic(label: string) {
      track(phase + label, label, phase, 10);
    }
    if (continuation.result === "Checkmate") tactic("Mate in one available");
    else if (continuation.checkedKing !== null && next.checkedKing === null) tactic("Skipped a check");
    if (best.move.capture !== undefined && played.capture === undefined) {
      tactic(best.move.capture === game.lastMove?.to ? "Skipped a recapture" : "Skipped a capture");
    }
    if (reply?.capture !== undefined && pieceAt(next.position.squares, reply.capture)?.toUpperCase() !== "P") {
      tactic(reply.capture === played.to ? "Moved piece can be taken" : "Another piece can be taken");
    }
    if (game.checkedKing !== null) tactic("Answering a check");
    if (phase === "Endgame" && choice.startsWith("K") && !actual.startsWith("K")) tactic("Missed king move");
    if (phase === "Endgame" && /^[a-h][1-8]/.test(choice) && !/^[a-h][1-8]/.test(actual)) {
      tactic("Missed pawn push");
    }
  }

  return [...groups.values()].flatMap(group => {
    const games = new Set(group.examples.map(item => item.source)).size;
    if (games < 3) return [];
    group.examples.sort((a, b) => b.loss - a.loss);
    return [{ label: group.label, detail: group.detail, games, total: group.opportunities.size, examples: group.examples }];
  }).sort((a, b) => b.games - a.games || a.total - b.total);
}
