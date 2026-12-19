import { createGame, pieceAt, remainingCastlingRights, toFen, writeSquare } from "../rules/index.ts";
import type { BoardSquares, Game, Piece } from "../rules/index.ts";

type Position = Game["position"];

export function editorDraft(current: Game, position: Position, fen = toFen(position)) {
  // While a FEN is incomplete, keep the last board visible but stop analysis.
  const original = toFen(current.position);
  let game: Game;
  try {
    game = fen === original ? current : createGame(fen);
  } catch {
    return { position, fen, game: null };
  }
  if (game !== current && toFen(game.position) === original) game = current;
  return { position: game.position, fen, game };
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
