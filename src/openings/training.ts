import { uci } from "../rules/index.ts";
import type { Color, Game, LegalMove, Move } from "../rules/index.ts";
import { gameCount } from "./index.ts";
import type { OpeningBook } from "./index.ts";

export type TrainingStep =
  | { status: "play"; moves: readonly LegalMove[] }
  | { status: "reply"; move: LegalMove }
  | { status: "review"; moves: readonly LegalMove[]; move: LegalMove }
  | { status: "complete" };

export type OpeningHint = Readonly<{ from: number; to: number | undefined }>;

export type TrainingLine = ReturnType<typeof createTrainingLine>;

export function repertoireName(book: OpeningBook, side: Color, game: Game) {
  let matches = book.positions.get(game.key)?.variations?.[side] ?? [];

  // Distinct lines can transpose into the same position. Look back only to break ties.
  for (let previous = game.previous; previous && matches.length > 1; previous = previous.previous) {
    const earlier = book.positions.get(previous.key)?.variations?.[side];
    if (!earlier?.length) break;
    const shared = matches.filter(line => earlier.includes(line));
    if (!shared.length) break;
    matches = shared;
  }
  const first = matches[0];
  if (!first || matches.some(line => line.family !== first.family)) return;
  if (matches.length === 1) return first.family + " · " + first.name;
  const base = first.name.split(" · ")[0];
  if (matches.every(line => line.name.split(" · ")[0] === base)) return first.family + " · " + base;
  return first.family;
}

export function createTrainingLine(side: Color, random = Math.random) {
  const draws = new Map<string, number>();

  function step(book: OpeningBook, game: Game, atEnd: boolean) {
    // Repeat the same automatic replies on a retry. Manual review still offers a fresh random reply.
    if (!atEnd) return trainingStep(book, side, game, false, random);
    return trainingStep(book, side, game, true, () => {
      const draw = draws.get(game.key) ?? random();
      draws.set(game.key, draw);
      return draw;
    });
  }

  return { side, step };
}

export function trainingHint(step: TrainingStep | undefined, count: number): OpeningHint | undefined {
  if (!step || step.status === "complete" || step.status === "reply" || !count) return;
  const move = step.moves[0];
  if (!move) throw new Error("Missing practice move.");
  return { from: move.from, to: count > 1 ? move.to : undefined };
}

export function acceptsMove(step: TrainingStep | undefined, move: Move) {
  if (!step || step.status === "complete") return true;
  if (step.status === "reply") return false;
  const text = uci(move);
  return step.moves.some(candidate => uci(candidate) === text);
}

export function trainingStep(
  book: OpeningBook, side: Color, game: Game, atEnd = true, random = Math.random,
): TrainingStep | undefined {
  if (game.result) return;
  const choices = book.positions.get(game.key)?.practice?.[side];
  if (!choices?.length) {
    // A free-play position outside the repertoire isn't a finished exercise.
    if (game.previous?.position.turn !== side || !game.lastMove) return;
    const previous = book.positions.get(game.previous.key)?.practice?.[side];
    const text = uci(game.lastMove);
    if (previous?.some(row => row.uci === text)) return { status: "complete" };
    return;
  }

  function legal(text: string) {
    const move = game.moves.find(move => uci(move) === text);
    if (!move) throw new Error("Illegal repertoire move " + text);
    return move;
  }
  if (game.position.turn === side) return { status: "play", moves: choices.map(row => legal(row.uci)) };

  // Compress game counts so uncommon responses still get regular practice.
  const replies = choices.map(row => ({ row, weight: Math.log2(2 + gameCount(row)) }));
  let draw = random() * replies.reduce((sum, reply) => sum + reply.weight, 0);
  for (const { row, weight } of replies) {
    draw -= weight;
    if (draw >= 0) continue;
    const move = legal(row.uci);
    if (atEnd) return { status: "reply", move };
    return { status: "review", move, moves: choices.map(row => legal(row.uci)) };
  }
  throw new Error("Could not select an opening reply.");
}
