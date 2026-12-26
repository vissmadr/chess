import { readGames, writePgn } from "../pgn.ts";
import { createGame, pieceAt, remainingCastlingRights, toFen, writeSquare } from "../rules/index.ts";
import type { BoardSquares, Game, Piece } from "../rules/index.ts";

type Position = Game["position"];

export type EditorDraft = {
  position: Position;
  fen: string;
  pgn: string;
  line: readonly Game[];
  invalid: "fen" | "pgn" | null;
};

export function editorDraft(line: readonly Game[], pgn = writePgn(line)): EditorDraft {
  const game = line.at(-1);
  if (!game) throw new Error("Missing editor position.");
  return { position: game.position, fen: toFen(game.position), pgn, line, invalid: null };
}

export function editFen(original: EditorDraft, position: Position, fen = toFen(position)): EditorDraft {
  let game: Game;
  try {
    game = createGame(fen);
  } catch {
    return { position, fen, pgn: "", line: [], invalid: "fen" };
  }
  if (toFen(game.position) === original.fen) return { ...original, fen };
  return { ...editorDraft([game]), fen };
}

export function editPgn(draft: EditorDraft, pgn: string): EditorDraft {
  let game;
  try {
    [game] = readGames(pgn, "single");
  } catch {
    return { ...draft, pgn, invalid: "pgn" };
  }
  if (!game) throw new Error("Missing PGN game.");
  return editorDraft(game.line, pgn);
}

export function placePiece(position: Position, index: number, tool: Piece | null): Position {
  const piece = pieceAt(position.squares, index);
  if (!piece && !tool) return position;
  return setPiece(position, index, tool === piece ? null : tool);
}

export function movePiece(position: Position, from: number, to: number): Position {
  if (from === to) return position;
  const piece = pieceAt(position.squares, from);
  if (!piece) throw new Error(`Missing editor piece at ${from}.`);
  return setPiece(position, to, piece, from);
}

function setPiece(position: Position, to: number, piece: Piece | null, from?: number): Position {
  const squares: [...BoardSquares] = [...position.squares];
  if (from !== undefined) writeSquare(squares, from, null);
  writeSquare(squares, to, piece);
  const castling = remainingCastlingRights(position.castling, from, to);
  return { ...position, squares, castling, enPassant: null, halfmoves: 0 };
}
