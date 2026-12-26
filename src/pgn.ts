import { applyMove, createGame, notation } from "./rules/index.ts";
import type { Game } from "./rules/index.ts";

export type RecordedGame = {
  line: readonly Game[];
  white: string;
  black: string;
  result: string;
  date: string;
  link: string;
};

export function decodeTag(value: string) {
  return value.replace(/\\(["\\])/g, "$1");
}

// Read standard chess main lines. Comments may contain clocks, tags and parentheses.
export function readGames(text: string) {
  const games: RecordedGame[] = [];
  let tags = new Map<string, string>();
  let line: Game[] = [];
  let depth = 0;
  let plies = 0;

  function finish(result = tags.get("Result") ?? "*") {
    if (line.length) {
      games.push({
        line, white: tags.get("White") ?? "", black: tags.get("Black") ?? "",
        result, date: tags.get("Date") ?? "", link: tags.get("Link") ?? "",
      });
    }
    line = [];
    tags = new Map();
  }

  const tokens = /\s+|;[^\r\n]*|\{[^}]*\}|\[(\w+)\s+"((?:\\.|[^"\\])*)"\s*\]|\$\d+|\d+\.+|[()*]|[^\s()[\]{};$*]+|./g;
  for (const [token, tag, value] of text.matchAll(tokens)) {
    if (/^[\s;{$]/.test(token) || /^\d+\./.test(token)) {
      if (token === "{" || token === "$") throw new Error("Incomplete PGN annotation.");
      continue;
    }
    if (token === "(") depth++;
    else if (token === ")") {
      if (!depth) throw new Error("Unexpected closing parenthesis in PGN.");
      depth--;
    } else if (depth) continue;
    else if (tag && value !== undefined) {
      if (line.length) finish();
      tags.set(tag, decodeTag(value));
    } else if (["1-0", "0-1", "1/2-1/2", "*"].includes(token)) {
      finish(token);
    } else {
      if (++plies > 8000 || games.length >= 50) throw new Error("Choose up to 50 games and 8,000 plies.");
      if (!line.length) line.push(createGame(tags.get("FEN")));
      const game = line.at(-1);
      if (!game) throw new Error("Missing PGN starting position.");
      const san = token.replace(/[+#!?]+$/, "").replaceAll("0", "O");
      const move = game.moves.find(candidate => notation(game, candidate) === san);
      const next = move && applyMove(game, move);
      if (!next) throw new Error(`Invalid PGN move in game ${games.length + 1} at ply ${line.length}.`);
      line.push(next);
    }
  }
  if (depth) throw new Error("Unclosed PGN variation.");
  finish();
  if (!games.length) throw new Error("No games found in PGN.");
  return games;
}
