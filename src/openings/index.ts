import { applyMove, createGame, uci } from "../rules/index.ts";
import type { Color, Game } from "../rules/index.ts";

export type OpeningLine = Readonly<{
  family: string;
  name: string;
  moves: readonly string[];
}>;
export type OpeningMove = Readonly<{
  uci: string;
  white: number;
  draws: number;
  black: number;
  book: boolean;
}>;
export type OpeningPosition = Readonly<{
  name?: string;
  moves: readonly OpeningMove[];
  practice?: Readonly<Record<Color, readonly OpeningMove[]>>;
  variations?: Readonly<Record<Color, readonly OpeningLine[]>>;
}>;
export type OpeningBook = Readonly<{
  lines: readonly OpeningLine[];
  positions: ReadonlyMap<string, OpeningPosition>;
}>;

export function gameCount(move: OpeningMove) {
  return move.white + move.draws + move.black;
}

export function isBookMove(book: OpeningBook, game: Game) {
  if (!game.previous || !game.lastMove || game.result) return false;
  const move = uci(game.lastMove);
  return book.positions.get(game.previous.key)?.moves.some(m => m.uci === move && m.book) ?? false;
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
    const move = game.moves.find(m => uci(m) === text);
    const next = move && applyMove(game, move);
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

function readChoices(entries: unknown, moves: readonly OpeningMove[]) {
  if (!Array.isArray(entries) || new Set(entries).size !== entries.length) throw new Error("Invalid repertoire moves.");
  return entries.map(text => {
    const move = moves.find(move => move.uci === text);
    if (!move) throw new Error("Unknown repertoire move.");
    return move;
  });
}

function readVariations(indexes: unknown, lines: readonly OpeningLine[]) {
  if (!Array.isArray(indexes) || new Set(indexes).size !== indexes.length) {
    throw new Error("Invalid repertoire variations.");
  }
  return indexes.map(index => {
    const line = Number.isInteger(index) && lines[index];
    if (!line) throw new Error("Unknown repertoire variation.");
    return line;
  });
}

export function readOpeningBook(lines: unknown, rows: unknown): OpeningBook {
  if (!Array.isArray(lines) || !lines.length || !lines.every(isLine)) throw new Error("Invalid opening lines.");
  if (!Array.isArray(rows) || !rows.length) throw new Error("Missing opening positions.");
  const positions = new Map<string, OpeningPosition>();
  for (const row of rows) {
    if (!Array.isArray(row) || (row.length !== 3 && row.length !== 7)) throw new Error("Invalid opening position.");
    const [key, name, entries] = row;
    if (typeof key !== "string" || !key || positions.has(key) || typeof name !== "string" || !Array.isArray(entries)) {
      throw new Error("Invalid opening position.");
    }
    const moves: OpeningMove[] = [];
    for (const entry of entries) {
      if (!Array.isArray(entry) || entry.length !== 5) throw new Error("Invalid opening move.");
      const [uci, white, draws, black, book] = entry;
      if (!isMove(uci) || !isCount(white) || !isCount(draws) || !isCount(black) || typeof book !== "boolean") {
        throw new Error("Invalid opening move.");
      }
      if (moves.some(move => move.uci === uci)) throw new Error(`Duplicate opening move ${uci} in ${key}.`);
      moves.push({ uci, white, draws, black, book });
    }
    const repertoire = row.length === 7 ? {
      practice: { white: readChoices(row[3], moves), black: readChoices(row[4], moves) },
      variations: { white: readVariations(row[5], lines), black: readVariations(row[6], lines) },
    } : undefined;
    const practice = repertoire?.practice;
    for (const move of moves) {
      if (move.book && !gameCount(move) && !practice?.white.includes(move) && !practice?.black.includes(move)) {
        throw new Error(`No games for book move ${move.uci} in ${key}.`);
      }
    }
    const position = name ? { name, moves } : { moves };
    positions.set(key, repertoire ? { ...position, ...repertoire } : position);
  }
  const start = positions.get(createGame().key);
  if (!start) throw new Error("Missing initial opening position.");
  if (!start.practice?.white.length || !start.practice.black.length) throw new Error("Missing repertoire.");
  return { lines, positions };
}
