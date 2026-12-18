import { pieceAt, squareName } from "./board-position.ts";
import { notation, uci } from "./game.ts";
import type { Game } from "./game.ts";
import type { LegalMove } from "./position.ts";

export function matchingMoves(game: Game, text: string): readonly LegalMove[] {
  const input = text.trim().replace(/[+#]$/, "");
  const lower = input.toLowerCase();
  const castle = lower.replaceAll("0", "o");
  if (castle === "o-o" || castle === "oo") return game.moves.filter(move => move.castle && move.to > move.from);
  if (castle === "o-o-o" || castle === "ooo") return game.moves.filter(move => move.castle && move.to < move.from);

  const parts = /^([a-hknqr1-8]{0,3})(x?)([a-h][1-8])(?:=?([qrbn]))?$/.exec(lower);
  if (!parts) return [];
  const [, prefix, capture, target, promotion] = parts;
  const matches = game.moves.filter(move => {
    if (squareName(move.to) !== target) return false;
    if (capture && move.capture === undefined) return false;
    if (promotion && move.promotion !== promotion) return false;

    const origin = squareName(move.from);
    if (prefix === origin) return true;
    const piece = pieceAt(game.position.squares, move.from)?.toLowerCase();
    if (!piece) throw new Error("A legal move must start on an occupied square.");
    const file = origin.charAt(0);
    if (piece === "p") return prefix === (move.capture === undefined ? "" : file);
    return prefix === piece || prefix === piece + file || prefix === piece + origin.charAt(1)
      || prefix === piece + origin;
  });

  // Preserve exact notation when folding case would confuse a bishop with the b-file.
  if (matches.length > 1) {
    const exact = matches.find(move => notation(game, move) === input || uci(move) === input);
    if (exact) return [exact];
  }
  return matches;
}
