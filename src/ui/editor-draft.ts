import { castles, createGame, pieceAt, toFen } from "../rules/index.ts";
import type { BoardSquares, Game, Piece, Rank } from "../rules/index.ts";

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
  const cleared = setPiece(position, from, null);
  return setPiece(cleared, to, piece);
}

function setPiece(position: Position, index: number, piece: Piece | null): Position {
  const squares: [...BoardSquares] = [...position.squares];
  const row = Math.floor(index / 8);
  const rank = squares[row];
  if (!rank) throw new Error("Missing editor rank.");
  const changed: [...Rank] = [...rank];
  changed[index % 8] = piece;
  squares[row] = changed;

  const castling = castles.filter(castle => position.castling.includes(castle.right)
    && castle.king !== index && castle.rook !== index).map(castle => castle.right).join("");
  return { ...position, squares, castling, enPassant: null, halfmoves: 0 };
}
