import { findUciMove, uci } from "../rules/index.ts";
import type { Color, Game, LegalMove, Move } from "../rules/index.ts";
import { ideaReady } from "./ideas.ts";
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
  const position = book.positions.get(game.key)?.[side];
  if (!position) return;
  // While a reply is pending, keep explaining the opponent’s last move.
  const reaction = game.position.turn !== side && position.moves.length && game.previous ? game.previous : game;
  let matches = book.positions.get(reaction.key)?.[side]?.variations ?? position.variations;

  // Distinct lines can transpose into the same position. Look back only to break ties.
  for (let previous = reaction.previous; previous && matches.length > 1; previous = previous.previous) {
    const earlier = book.positions.get(previous.key)?.[side]?.variations;
    if (!earlier?.length) break;
    const shared = matches.filter(line => earlier.includes(line));
    if (!shared.length) break;
    matches = shared;
  }
  const first = matches[0];
  if (!first || matches.some(line => line.family !== first.family)) return;
  const base = first.name.split(" · ")[0];
  if (matches.some(line => line.name.split(" · ")[0] !== base)) return first.family;

  if (matches.length === 1 && first.name !== base) {
    const name = first.family + " · " + first.name;
    if (ideaReady(name, reaction)) return name;
  }
  const sharedName = first.family + " · " + base;
  if (ideaReady(sharedName, reaction)) return sharedName;
  return first.family;
}

type Variation = {
  line: readonly Game[];
  reply: string;
  used: ReadonlySet<string>;
  number: number;
};

export function createTrainingLine(side: Color, source: readonly Game[] | Variation, random = Math.random) {
  const variation = "line" in source ? source : undefined;
  const history = "line" in source ? source.line : source;
  const replies = new Map<string, string>();

  function remember(game: Game) {
    if (!game.previous || !game.lastMove || game.previous.position.turn === side) return;
    replies.set(game.previous.key, uci(game.lastMove));
  }

  for (const game of history) remember(game);
  if (variation) {
    const branch = variation.line.at(-1);
    if (!branch) throw new Error("Missing repertoire branch.");
    replies.set(branch.key, variation.reply);
  }

  function nextVariation(book: OpeningBook, line: readonly Game[]): Variation | undefined {
    const number = (variation?.number ?? 0) + 1;
    if (number > 3) return;

    const used = new Set(variation?.used);
    for (const game of line) {
      if (game.previous && game.lastMove && game.previous.position.turn !== side) {
        used.add(game.previous.key + " " + uci(game.lastMove));
      }
    }

    // Prefer a developed setup, then nearby branches if the book is sparse.
    const target = side === "white" ? 7 : 8;
    let best: { index: number; choices: OpeningMove[] } | undefined;
    for (const [index, game] of line.entries()) {
      if (!index || game.position.turn === side) continue;
      if (best && Math.abs(index - target) > Math.abs(best.index - target)) continue;
      const moves = book.positions.get(game.key)?.[side]?.moves;
      if (!moves || moves.length < 2) continue;
      const choices = moves.filter(move => !used.has(game.key + " " + move.uci));
      if (choices.length) best = { index, choices };
    }
    if (!best) return;
    const reply = sampleReply(best.choices, random).uci;
    return { line: line.slice(0, best.index + 1), reply, used, number };
  }

  function step(book: OpeningBook, game: Game, atEnd: boolean): TrainingStep | undefined {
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

  return { side, history, step, remember, nextVariation };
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
