import sqlite3
import unittest
from contextlib import closing
from io import StringIO

from scripts.puzzles import build


class PuzzleImportTest(unittest.TestCase):
    def test_personal_opening_on_the_solvers_first_turn(self):
        source = StringIO("""PuzzleId,FEN,Moves,Rating,Popularity,NbPlays,Themes,OpeningTags
white,4k3/p7/8/8/8/3P1NP1/6B1/4K2R b K - 0 8,a7a6 e1g1,1200,95,1000,opening,English_Opening
black,5rk1/6b1/3p1np1/8/8/8/P7/4K3 w - - 0 9,a2a3 f8e8,1200,95,1000,middlegame,
opponent,5rk1/6b1/3p1np1/8/8/8/P7/4K3 b - - 0 9,f8e8 a2a3,1200,95,1000,opening,Kings_Indian_Attack
capture,4k3/8/8/7b/8/3P1NP1/6B1/5RK1 b - - 0 9,h5f3 g2f3,1200,95,1000,opening,
advanced,5rk1/6b1/5np1/3p4/8/8/P7/4K3 w - - 0 9,a2a3 f8e8,1200,95,1000,opening,Pirc_Defense
""")
        with closing(sqlite3.connect(":memory:")) as db:
            build(source, db)
            for color in ("white", "black"):
                rows = db.execute("""
                    SELECT id FROM puzzles JOIN search ON puzzles.rowid = search.rowid
                    WHERE search MATCH ?
                """, (f"personalOpening AND {color}",))
                self.assertEqual(rows.fetchall(), [(color,)])
