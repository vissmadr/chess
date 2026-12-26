import { applyMove, createGame, lastMoveText, notation, startingFen, toFen } from "./rules/index.ts";
import type { Game } from "./rules/index.ts";

export type RecordedGame = {
  line: readonly Game[];
  white: string;
  black: string;
  result: string;
  date: string;
  link: string;
};

export function gameResult(game: Game) {
  if (game.result === "Checkmate") return game.position.turn === "white" ? "0-1" : "1-0";
  return game.result ? "1/2-1/2" : "*";
}

export function writePgn(line: readonly Game[]) {
  const first = line[0];
  const last = line.at(-1);
  if (!first || !last) throw new Error("Missing PGN starting position.");
  const fen = toFen(first.position);
  if (line.length === 1 && fen === startingFen) return "";
  const setup = fen === startingFen ? "" : `[SetUp "1"]\n[FEN "${fen}"]\n\n`;
  const moves: string[] = [];
  for (const [index, game] of line.entries()) {
    if (!index) continue;
    if (!game.previous) throw new Error("Missing PGN move history.");
    const { turn, fullmove } = game.previous.position;
    if (turn === "white") moves.push(fullmove + ".");
    else if (index === 1) moves.push(fullmove + "...");
    moves.push(lastMoveText(game));
  }
  moves.push(gameResult(last));
  return setup + moves.join(" ");
}

export function decodeTag(value: string) {
  return value.replace(/\\(["\\])/g, "$1");
}

// Read standard chess main lines. Comments may contain clocks, tags and parentheses.
export function readGames(text: string, mode: "archive" | "single" = "archive") {
  const games: RecordedGame[] = [];
  let tags = new Map<string, string>();
  let line: Game[] = [];
  let depth = 0;
  let plies = 0;

  function finish(result = tags.get("Result") ?? "*") {
    if (mode === "single" && !line.length && tags.has("FEN")) line.push(createGame(tags.get("FEN")));
    if (line.length) {
      if (mode === "single" && games.length) throw new Error("Paste one game.");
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
