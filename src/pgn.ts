import { applyMove, createGame, lastMoveText, notation, startingFen, toFen } from "./rules/index.ts";
import type { Game } from "./rules/index.ts";

function gameResult(game: Game) {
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

// Comments may contain clocks, tags and parentheses.
export function readPgn(text: string): readonly Game[] {
  const line: Game[] = [];
  let fen: string | undefined;
  let depth = 0;
  let finished = false;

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
    else if (finished) throw new Error("Paste one game.");
    else if (tag) {
      if (line.length) throw new Error("Paste one game.");
      if (tag === "FEN") fen = value;
    } else if (["1-0", "0-1", "1/2-1/2", "*"].includes(token)) {
      finished = true;
    } else {
      if (line.length > 8000) throw new Error("Choose up to 8,000 plies.");
      if (!line.length) line.push(createGame(fen));
      const game = line.at(-1);
      if (!game) throw new Error("Missing PGN starting position.");
      const san = token.replace(/[+#!?]+$/, "").replaceAll("0", "O");
      const move = game.moves.find(candidate => notation(game, candidate) === san);
      const next = move && applyMove(game, move);
      if (!next) throw new Error(`Invalid PGN move at ply ${line.length}.`);
      line.push(next);
    }
  }
  if (depth) throw new Error("Unclosed PGN variation.");
  if (!line.length && fen !== undefined) line.push(createGame(fen));
  if (!line.length) throw new Error("No game found in PGN.");
  return line;
}
