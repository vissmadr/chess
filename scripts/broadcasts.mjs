import { createGame, toFen } from "../src/rules/index.ts";

const initialFen = toFen(createGame().position);
const outcomes = ["1-0", "1/2-1/2", "0-1"];

// Lichess exports a single main line with clock and evaluation comments.
export function readBroadcast(record) {
  const split = record.search(/\r?\n\r?\n/);
  if (split < 0) return;
  const tags = record.slice(0, split);
  if (!tags.includes('[Variant "Standard"]')) return;
  if (tags.includes("[FEN ") && !tags.includes(`[FEN "${initialFen}"]`)) return;
  // Exclude the very high ratings used for computer events.
  if (!/\[WhiteElo "2[2-9]\d\d"\]/.test(tags) || !/\[BlackElo "2[2-9]\d\d"\]/.test(tags)) return;
  const result = outcomes.indexOf(tags.match(/\[Result "(.*?)"\]/)?.[1]);
  if (result < 0) return;

  const text = record.slice(split).replace(/\{[^}]*\}/g, " ").trim();
  if (text.includes("(") || !text.startsWith("1.")) return;
  const moves = text.replace(/[?!]|\$\d+|\d+\.+/g, "").trim().split(/\s+/);
  if (outcomes.includes(moves.at(-1))) moves.pop();
  if (!moves.length) return;

  // Separate broadcasts can carry the same game with different clocks and commentary.
  const white = tags.match(/\[White "(.*?)"\]/)?.[1];
  const black = tags.match(/\[Black "(.*?)"\]/)?.[1];
  const date = tags.match(/\[Date "(.*?)"\]/)?.[1] ?? tags.match(/\[UTCDate "(.*?)"\]/)?.[1];
  const round = tags.match(/\[Round "(.*?)"\]/)?.[1];
  const id = white && black && date ? [white, black, date, round, result, ...moves].join("\t") : undefined;
  return { id, result, opening: moves.slice(0, 40) };
}
