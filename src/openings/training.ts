import { notation, uci } from "../rules/index.ts";
import type { Color, Game, LegalMove } from "../rules/index.ts";
import { gameCount } from "./index.ts";
import type { OpeningBook, OpeningLine, OpeningMove } from "./index.ts";
import type { Lesson } from "./lessons.ts";

export type Drill =
  | { mode: "Practice" | "Reactions"; side: Color; line: OpeningLine }
  | { mode: Lesson["mode"]; side: Color; lesson: Lesson };

export type TrainingStep = Readonly<{
  status: "play" | "reply" | "complete" | "miss";
  moves: readonly LegalMove[];
  note?: string;
}>;

function lessonChoices(lesson: Lesson, history: readonly Game[], game: Game) {
  const played = history.map(snapshot => {
    if (!snapshot.previous || !snapshot.lastMove) throw new Error("Missing lesson move.");
    return notation(snapshot.previous, snapshot.lastMove);
  });
  const lines = lesson.lines.map(line => line.split(" "));
  if (lesson.mode === "Development") {
    const plan = lines[0];
    if (!plan) throw new Error("Missing development plan.");
    const player = lesson.side === "white" ? 0 : 1;
    const remaining = plan.filter((_, i) => i % 2 === player);
    for (const [i, move] of played.entries()) {
      if (i % 2 !== player) {
        if (move !== plan[i]) return;
        continue;
      }
      const index = remaining.indexOf(move);
      if (index < 0) return;
      remaining.splice(index, 1);
    }
    if (!remaining.length) return [];
    if (game.position.turn === lesson.side) return remaining;
    return plan.slice(played.length, played.length + 1);
  }
  const matches = lines.filter(line => played.every((move, i) => line[i] === move));
  if (!matches.length) return;
  return matches.flatMap(line => line.slice(played.length, played.length + 1));
}

function chooseReply(choices: readonly OpeningMove[], random: () => number) {
  // A named variation with no recorded games still gets a chance.
  const weight = (move: OpeningMove) => Math.max(1, gameCount(move));
  let draw = random() * choices.reduce((sum, move) => sum + weight(move), 0);
  for (const move of choices) {
    draw -= weight(move);
    if (draw < 0) return move.uci;
  }
  throw new Error("Could not select an opening reply.");
}

// Keep replies in the selected family until the named lines run out, then follow the position.
function reactions(book: OpeningBook, selected: OpeningLine, history: readonly Game[], side: Color, random: () => number) {
  const family = selected.name.split(":")[0];
  let lines = book.lines.filter(line => line.name === family || line.name.startsWith(family + ":"));
  let onLine = true;
  for (const [i, game] of history.entries()) {
    const preferred = onLine ? selected.moves[i] : undefined;
    const player = game.position.turn === side;
    const entries = book.positions.get(game.key)?.moves ?? [];
    const named = new Set(lines.map(line => line.moves[i]));
    const branches = entries.filter(move => named.has(move.uci) && (!player || move.book || move.uci === preferred));
    const choices = branches.length ? branches : entries.filter(move => move.book);
    const played = history[i + 1]?.lastMove;
    if (!played) {
      if (!choices.length || game.result) return [];
      if (!player) return [chooseReply(choices, random)];
      const moves = choices.sort((a, b) => gameCount(b) - gameCount(a)).map(move => move.uci);
      if (preferred) return [preferred, ...moves.filter(text => text !== preferred)];
      return moves;
    }
    const text = uci(played);
    if (!choices.some(move => move.uci === text)) return;
    if (text !== preferred) onLine = false;
    lines = lines.filter(line => line.moves[i] === text);
  }
}

export function trainingStep(book: OpeningBook, drill: Drill, game: Game, random = Math.random): TrainingStep {
  const history: Game[] = [];
  for (let current: Game | null = game; current; current = current.previous) history.push(current);
  history.reverse();
  let choices: readonly string[] | undefined;
  if ("lesson" in drill) {
    choices = lessonChoices(drill.lesson, history.slice(1), game);
  } else if (drill.mode === "Practice") {
    const line = drill.line.moves;
    if (history.slice(1).every((g, i) => g.lastMove && uci(g.lastMove) === line[i])) {
      choices = line.slice(history.length - 1, history.length);
    }
  } else {
    choices = reactions(book, drill.line, history, drill.side, random);
  }
  if (!choices) return { status: "miss", moves: [] };
  if (!choices.length) {
    if ("lesson" in drill) return { status: "complete", moves: [], note: drill.lesson.takeaway };
    return { status: "complete", moves: [] };
  }

  if (game.result) return { status: "miss", moves: [] };
  const legal = new Map(game.moves.map(move => ["lesson" in drill ? notation(game, move) : uci(move), move]));
  const moves: LegalMove[] = [];
  for (const text of new Set(choices)) {
    const move = legal.get(text);
    if (move) moves.push(move);
    else if (drill.mode !== "Development") throw new Error("Illegal training move " + text);
  }
  if (!moves.length) throw new Error("Unreachable development plan.");
  if (game.position.turn === drill.side) return { status: "play", moves };
  if (moves.length === 1) return { status: "reply", moves };
  const index = Math.floor(random() * moves.length);
  return { status: "reply", moves: moves.slice(index, index + 1) };
}
