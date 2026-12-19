import { findUciMove, uci } from "../rules/index.ts";
import type { Color, Game, LegalMove, Move } from "../rules/index.ts";
import { gameCount } from "./index.ts";
import type { OpeningBook, OpeningMove } from "./index.ts";

type TrainingStep =
  | { status: "play"; moves: readonly LegalMove[] }
  | { status: "reply"; move: LegalMove }
  | { status: "review"; moves: readonly LegalMove[]; move: LegalMove }
  | { status: "complete" };

export type OpeningHint = Readonly<{ from: number; to: number | undefined }>;

export type TrainingLine = ReturnType<typeof createTrainingLine>;

export function repertoireName(book: OpeningBook, side: Color, game: Game) {
  let matches = book.positions.get(game.key)?.[side]?.variations ?? [];

  // Distinct lines can transpose into the same position. Look back only to break ties.
  for (let previous = game.previous; previous && matches.length > 1; previous = previous.previous) {
    const earlier = book.positions.get(previous.key)?.[side]?.variations;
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

export function createTrainingLine(side: Color, history: readonly Game[] = [], random = Math.random) {
  const replies = new Map<string, string>();

  function remember(game: Game) {
    if (!game.previous || !game.lastMove || game.previous.position.turn === side) return;
    replies.set(game.previous.key, uci(game.lastMove));
  }

  for (const game of history) remember(game);

  function step(book: OpeningBook, game: Game, atEnd = true): TrainingStep | undefined {
    if (game.result) return;
    const choices = book.positions.get(game.key)?.[side]?.moves;
    if (!choices) return;
    if (!choices.length) {
      // A loaded position at the end of a line is only a completion after a practice move.
      if (game.previous?.position.turn !== side || !game.lastMove) return;
      const previous = book.positions.get(game.previous.key)?.[side];
      const text = uci(game.lastMove);
      if (previous?.moves.some(row => row.uci === text)) return { status: "complete" };
      return;
    }

    function legal(row: OpeningMove) {
      const move = findUciMove(game, row.uci);
      if (!move) throw new Error("Illegal repertoire move " + row.uci);
      return move;
    }
    if (game.position.turn === side) return { status: "play", moves: choices.map(legal) };
    if (!atEnd) return { status: "review", move: legal(sampleReply(choices, random)), moves: choices.map(legal) };

    // Loaded games can contain replies outside the repertoire.
    const saved = replies.get(game.key);
    const reply = choices.find(row => row.uci === saved) ?? sampleReply(choices, random);
    replies.set(game.key, reply.uci);
    return { status: "reply", move: legal(reply) };
  }

  return { side, step, remember };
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

function sampleReply(choices: readonly OpeningMove[], random: () => number) {
  // Compress game counts so uncommon responses still get regular practice.
  const replies = choices.map(row => ({ row, weight: Math.log2(2 + gameCount(row)) }));
  let draw = random() * replies.reduce((sum, reply) => sum + reply.weight, 0);
  for (const { row, weight } of replies) {
    draw -= weight;
    if (draw < 0) return row;
  }
  throw new Error("Could not select an opening reply.");
}
