"""Build the read-only practice database from the Lichess puzzle export."""
import csv
import sqlite3
import sys
from compression import zstd
from contextlib import closing
from pathlib import Path


def build(source, database):
    database.executescript("""
        CREATE TABLE puzzles (
            id TEXT NOT NULL UNIQUE,
            rating INTEGER NOT NULL,
            fen TEXT NOT NULL,
            moves TEXT NOT NULL
        ) STRICT;
        CREATE VIRTUAL TABLE search USING fts5(tags, content='', detail=none, columnsize=0);
    """)
    count = 0
    with database:
        for count, row in enumerate(csv.DictReader(source), 1):
            rating = int(row["Rating"])
            fen = row["FEN"]
            # The first move is the opponent's setup move.
            solver = {"w": "black", "b": "white"}[fen.split()[1]]
            tags = f"{row['Themes']} {solver} r{rating // 100}"
            if int(row["Popularity"]) >= 95 and int(row["NbPlays"]) >= 1000:
                tags += " popular"
            database.execute("INSERT INTO puzzles(rowid, id, rating, fen, moves) VALUES (?, ?, ?, ?, ?)",
                             (count, row["PuzzleId"], rating, fen, row["Moves"]))
            database.execute("INSERT INTO search(rowid, tags) VALUES (?, ?)", (count, tags))
        if not count:
            raise ValueError("Empty puzzle export")
        database.execute("INSERT INTO search(search) VALUES ('optimize')")
    return count


if __name__ == "__main__":
    target = Path("data/puzzles.sqlite")
    target.parent.mkdir(exist_ok=True)
    temporary = target.with_suffix(".tmp")
    temporary.unlink(missing_ok=True)
    with zstd.open(sys.argv[1], "rt", encoding="utf-8", newline="") as source:
        with closing(sqlite3.connect(temporary)) as database:
            count = build(source, database)
    temporary.replace(target)
    print(f"Imported {count:,} puzzles into {target}")
