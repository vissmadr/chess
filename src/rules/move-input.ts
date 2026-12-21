import { pieceAt, squareName } from "./board-position.ts";
import { notation, uci } from "./notation.ts";
import type { Game } from "./game.ts";
import type { LegalMove } from "./position.ts";

function spellings(game: Game, move: LegalMove, target: string) {
  const piece = pieceAt(game.position.squares, move.from)?.toLowerCase();
  if (!piece) throw new Error("A legal move must start on an occupied square.");
  const origin = squareName(move.from);
  const file = origin.charAt(0);
  const prefixes = piece === "p"
    ? [origin, move.capture === undefined ? "" : file]
    : [origin, piece, piece + file, piece + origin.charAt(1), piece + origin];
  const forms: string[] = [];
  function add(base: string) {
    forms.push(base);
    if (move.promotion) forms.push(base + move.promotion, base + "=" + move.promotion);
  }

  if (move.castle) {
    if (move.to > move.from) forms.push("o-o", "oo");
    else forms.push("o-o-o", "ooo");
  }
  for (const prefix of prefixes) {
    add(prefix + target);
    if (move.capture !== undefined) add(prefix + "x" + target);
  }
  return forms;
}

function normalize(text: string) {
  return text.toLowerCase().replaceAll("0", "o");
}

export function movePrefixLength(game: Game, text: string) {
  const input = normalize(text);
  let longest = 0;
  for (const move of game.moves) {
    for (const spelling of spellings(game, move, squareName(move.to))) {
      let i = 0;
      while (i < spelling.length && spelling[i] === input[i]) i++;
      if (i === spelling.length && (input[i] === "+" || input[i] === "#")) i++;
      if (i === input.length) return i;
      longest = Math.max(longest, i);
    }
  }
  return longest;
}

export function matchingMoves(game: Game, text: string): readonly LegalMove[] {
  const input = text.trim().replace(/[+#]$/, "");
  const lower = normalize(input);
  const matches = game.moves.filter(move => {
    const target = squareName(move.to);
    if (!move.castle && !lower.includes(target)) return false;
    return spellings(game, move, target).includes(lower);
  });

  // Case distinguishes a bishop from the b-file, even before a promotion is chosen.
  if (matches.length < 2) return matches;
  const exact = matches.filter(move => {
    const san = notation(game, move);
    const coordinates = uci(move);
    if (san === input || coordinates === input) return true;
    return move.promotion && (san.startsWith(input + "=") || coordinates.slice(0, 4) === input);
  });
  return exact.length ? exact : matches;
}
