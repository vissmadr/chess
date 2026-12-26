"""Build the read-only practice database from the Lichess puzzle export."""
import csv
import sqlite3
import sys
from compression import zstd
from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory


PERSONAL_OPENING = {
    "white": {"g2": "B", "f3": "N", "g3": "P", "d3": "P"},
    "black": {"g7": "b", "f6": "n", "g6": "p", "d6": "p"},
}
EMPTY_SQUARES = str.maketrans({str(n): "." * n for n in range(1, 9)})


def has_personal_opening(board, solver, moves):
    setup = PERSONAL_OPENING[solver]
    # The opponent can only remove a required piece by capturing on its square.
    # Neither pawn is far enough advanced to be captured en passant.
    if moves[2:4] in setup:
        return False
    ranks = board.split("/")
    for square, piece in setup.items():
        file, rank = square
        row = ranks[8 - int(rank)]
        if piece not in row or row.translate(EMPTY_SQUARES)[ord(file) - ord("a")] != piece:
            return False
    return True


def build(source, database):
    database.executescript("""
        CREATE TABLE puzzles (
            id TEXT NOT NULL UNIQUE,
            rating INTEGER NOT NULL,
            fen TEXT NOT NULL,
            moves TEXT NOT NULL,
            popularity INTEGER NOT NULL CHECK (popularity BETWEEN -100 AND 100)
        ) STRICT;
        CREATE VIRTUAL TABLE search USING fts5(tags, content='', detail=none, columnsize=0);
    """)
    count = 0
    with database:
        for count, row in enumerate(csv.DictReader(source), 1):
            rating = int(row["Rating"])
            fen = row["FEN"]
            # The first move is the opponent's setup move.
            board, turn, _ = fen.split(" ", 2)
            solver = {"w": "black", "b": "white"}[turn]
            tags = f"{row['Themes']} {solver} r{rating // 100}"
            if has_personal_opening(board, solver, row["Moves"]):
                tags += " personalOpening"
            database.execute("INSERT INTO puzzles(rowid, id, rating, fen, moves, popularity) VALUES (?, ?, ?, ?, ?, ?)",
                             (count, row["PuzzleId"], rating, fen, row["Moves"], int(row["Popularity"])))
            database.execute("INSERT INTO search(rowid, tags) VALUES (?, ?)", (count, tags))
        if not count:
            raise ValueError("Empty puzzle export")
        database.execute("INSERT INTO search(search) VALUES ('optimize')")
    return count


def import_puzzles(export, target):
    target.parent.mkdir(exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as directory:
        temporary = Path(directory) / target.name
        with zstd.open(export, "rt", encoding="utf-8", newline="") as source:
            with closing(sqlite3.connect(temporary)) as database:
                count = build(source, database)
        temporary.replace(target)
    return count


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit("Usage: python3 scripts/puzzles.py /path/to/lichess_db_puzzle.csv.zst")
    target = Path("data/puzzles.sqlite")
    count = import_puzzles(sys.argv[1], target)
    print(f"Imported {count:,} puzzles into {target}")
