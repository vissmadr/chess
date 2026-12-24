"""Build the offline three-piece mate distances from Gaviota and check against Syzygy."""

import argparse
import gzip
from pathlib import Path

import chess
import chess.gaviota
import chess.syzygy


def distances(mates, results):
    # Normalize the extra piece to White on files a-d. The app numbers a8 as 0.
    board = chess.Board.empty()
    data = bytearray()
    for piece in [chess.PAWN, chess.ROOK, chess.QUEEN]:
        for square in chess.SQUARES:
            if chess.square_file(square) >= 4:
                continue
            if piece == chess.PAWN and chess.square_rank(square) in (0, 7):
                continue
            board.clear_board()
            board.set_piece_at(square, chess.Piece(piece, chess.WHITE))
            for white in chess.SQUARES:
                if white == square:
                    data.extend(bytes(128))
                    continue
                board.set_piece_at(white, chess.Piece(chess.KING, chess.WHITE))
                for black in chess.SQUARES:
                    if black == square or chess.square_distance(white, black) < 2:
                        data.extend(bytes(2))
                        continue
                    board.set_piece_at(black, chess.Piece(chess.KING, chess.BLACK))
                    for turn in [chess.WHITE, chess.BLACK]:
                        board.turn = turn
                        if turn and board.was_into_check():
                            data.append(0)
                            continue
                        distance = mates.probe_dtm(board)
                        expected = 2 if distance > 0 else -2 if distance < 0 or board.is_checkmate() else 0
                        if results.probe_wdl(board) != expected:
                            raise ValueError(board.fen())
                        data.append(abs(distance))
                    board.remove_piece_at(black)
                board.remove_piece_at(white)
    return data


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gaviota")
    parser.add_argument("syzygy")
    args = parser.parse_args()
    with chess.gaviota.open_tablebase(args.gaviota) as mates, chess.syzygy.open_tablebase(args.syzygy) as results:
        data = distances(mates, results)
    output = Path(__file__).resolve().parents[1] / "public" / "three-piece.bin.gz"
    output.write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
