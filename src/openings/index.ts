import { applyUciMove, createGame, uci } from "../rules/index.ts";
import type { Color, Game } from "../rules/index.ts";

type OpeningLine = Readonly<{
  family: string;
  name: string;
  moves: readonly string[];
}>;
export type OpeningMove = Readonly<{
  uci: string;
  white: number;
  draws: number;
  black: number;
  // White-relative centipawns on either side of an approved move.
  book: Readonly<{ before: number; after: number }> | null;
}>;
type Repertoire = Readonly<{
  moves: readonly OpeningMove[];
  variations: readonly OpeningLine[];
}>;
type OpeningPosition = Readonly<{
  name: string;
  moves: readonly OpeningMove[];
  white: Repertoire | undefined;
  black: Repertoire | undefined;
}>;
export type OpeningBook = Readonly<{
  lines: readonly OpeningLine[];
  positions: ReadonlyMap<string, OpeningPosition>;
}>;

export function gameCount(move: OpeningMove) {
  return move.white + move.draws + move.black;
}

export function bookEvaluation(book: OpeningBook, game: Game) {
  if (!game.previous || !game.lastMove || game.result) return null;
  const move = uci(game.lastMove);
  return book.positions.get(game.previous.key)?.moves.find(m => m.uci === move)?.book ?? null;
}

export function isBookMove(book: OpeningBook, game: Game) {
  return bookEvaluation(book, game) !== null;
}

export function openingName(book: OpeningBook, game: Game) {
  for (let current: Game | null = game; current; current = current.previous) {
    const name = book.positions.get(current.key)?.name;
    if (name) return name;
  }
}

export function openingHistory(line: OpeningLine) {
  let game = createGame();
  const history = [game];
  for (const text of line.moves) {
    const next = applyUciMove(game, text);
    if (!next) throw new Error(`Invalid move ${text} in ${line.name}.`);
    game = next;
    history.push(game);
  }
  return history;
}

function isMove(text: unknown): text is string {
  return typeof text === "string" && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(text)
    && text.slice(0, 2) !== text.slice(2, 4);
}

function isLine(line: unknown): line is OpeningLine {
  return typeof line === "object" && !!line
    && "family" in line && typeof line.family === "string" && !!line.family
    && "name" in line && typeof line.name === "string" && !!line.name
    && "moves" in line && Array.isArray(line.moves) && !!line.moves.length && line.moves.every(isMove);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readMoves(key: string, entries: unknown) {
  if (!Array.isArray(entries)) throw new Error("Missing opening moves in " + key);
  const moves: OpeningMove[] = [];
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length !== 5) throw new Error("Invalid opening move in " + key);
    const [uci, white, draws, black, scores] = entry;
    if (!isMove(uci) || !isCount(white) || !isCount(draws) || !isCount(black)) {
      throw new Error("Invalid opening move in " + key);
    }
    if (scores !== null && (!Array.isArray(scores) || scores.length !== 2 || !scores.every(Number.isSafeInteger))) {
      throw new Error("Invalid opening evaluation in " + key);
    }
    const book = scores && { before: scores[0], after: scores[1] };
    if (moves.some(move => move.uci === uci)) throw new Error(`Duplicate opening move ${uci} in ${key}.`);
    moves.push({ uci, white, draws, black, book });
  }
  return moves;
}

function readRepertoire(
  side: Color, row: readonly unknown[], moves: readonly OpeningMove[], lines: readonly OpeningLine[],
): Repertoire | undefined {
  if (row.length === 3) return;
  const entries = row[side === "white" ? 3 : 4];
  const indexes = row[side === "white" ? 5 : 6];
  if (!Array.isArray(entries) || new Set(entries).size !== entries.length) throw new Error("Invalid repertoire moves.");
  if (!Array.isArray(indexes) || new Set(indexes).size !== indexes.length) {
    throw new Error("Invalid repertoire variations.");
  }
  if (!indexes.length) {
    if (entries.length) throw new Error(`Missing ${side} repertoire variation in ${row[0]}.`);
    return;
  }

  const choices = entries.map(text => {
    const move = moves.find(move => move.uci === text);
    if (!move) throw new Error("Unknown repertoire move.");
    return move;
  });
  const variations = indexes.map(index => {
    const line = Number.isInteger(index) && lines[index];
    if (!line) throw new Error("Unknown repertoire variation.");
    return line;
  });
  return { moves: choices, variations };
}

export function readOpeningBook(lines: unknown, rows: unknown): OpeningBook {
  if (!Array.isArray(lines) || !lines.length || !lines.every(isLine)) throw new Error("Invalid opening lines.");
  if (!Array.isArray(rows) || !rows.length) throw new Error("Missing opening positions.");
  const positions = new Map<string, OpeningPosition>();
  for (const row of rows) {
    if (!Array.isArray(row) || (row.length !== 3 && row.length !== 7)) throw new Error("Invalid opening position.");
    const [key, name, entries] = row;
    if (typeof key !== "string" || !key || positions.has(key) || typeof name !== "string") {
      throw new Error("Invalid opening position.");
    }
    const moves = readMoves(key, entries);
    const white = readRepertoire("white", row, moves, lines);
    const black = readRepertoire("black", row, moves, lines);
    for (const move of moves) {
      if (move.book && !gameCount(move) && !white?.moves.includes(move) && !black?.moves.includes(move)) {
        throw new Error(`No games for book move ${move.uci} in ${key}.`);
      }
    }
    positions.set(key, { name, moves, white, black });
  }
  const start = positions.get(createGame().key);
  if (!start) throw new Error("Missing initial opening position.");
  if (!start.white?.moves.length || !start.black?.moves.length) throw new Error("Missing repertoire.");
  const menu = [...start.white.variations, ...start.black.variations];
  if (menu.length !== lines.length || new Set(menu).size !== lines.length) {
    throw new Error("Opening lines do not match the repertoire index.");
  }
  return { lines, positions };
}
