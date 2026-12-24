"""Audit the app's Learn snapshots, notation, goals and defense with independent chess tables."""

import argparse
import json
import subprocess
from pathlib import Path
from urllib.request import urlopen

import chess
import chess.gaviota
import chess.syzygy


EXPORT = """
import { drills } from "./src/endgames/catalog.ts";
import { drillExample, drillResult } from "./src/endgames/drills.ts";
import { lastMoveText, toFen, uci } from "./src/rules/index.ts";

for (const drill of drills) {
  for (const [index, { goal }] of drill.positions.entries()) {
    for (const side of ["white", "black"]) {
      const selection = { drill, index, side };
      const games = drillExample(selection);
      const end = games.at(-1);
      const line = games.map(g => {
        if (drillResult(selection, g, end) !== (g === end ? "Complete" : undefined)) {
          throw new Error("Wrong completion at " + g.key);
        }
        return [toFen(g.position), g.lastMove && uci(g.lastMove), lastMoveText(g)];
      });
      console.log(JSON.stringify([drill.name, index + 1, goal, side, line]));
    }
  }
}
"""


def mainline(board, cache):
    fen = board.fen().replace(" ", "_")
    path = cache / ("line" + fen.replace("/", "-"))
    if not path.exists():
        with urlopen("https://tablebase.lichess.ovh/standard/mainline?fen=" + fen, timeout=30) as response:
            data = json.load(response)
        path.write_text(json.dumps(data))
    return json.loads(path.read_text())


def verify(goal, side, line, mates, results, cache):
    board = chess.Board(line[0][0])
    white = side == "white"
    expected = 0 if goal == "Draw or win" else 2
    proof = None
    if board.turn != white:
        raise ValueError("Wrong side to move")
    for ply, (fen, move, san) in enumerate(line):
        previous_count = len(board.piece_map())
        if ply:
            played = board.parse_uci(move)
            if san != board.san(played):
                raise ValueError(f"{fen} expected {board.san(played)}, got {san}")
            board.push(played)
            expected = -expected
        if not board.is_valid() or board.fen(en_passant="fen") != fen:
            raise ValueError(f"Board mismatch at {fen}")
        if expected and board.can_claim_draw():
            raise ValueError(f"Draw available at {fen}")
        if previous_count > 5:
            # Use one canonical probe for both orientations of each larger start.
            if not proof:
                proof = mainline(board if white else board.mirror(), cache)
                if proof["winner"] != "w" or proof["dtz"] <= 0 or expected != 2:
                    raise ValueError(f"Unexpected result at {fen}")
            if ply:
                step = proof["mainline"][ply - 1]
                canonical = move if white else move.translate(str.maketrans("12345678", "87654321"))
                if step["uci"] != canonical or step["dtz"] * expected <= 0:
                    raise ValueError(f"Unverified move {san} at {fen}")
            if len(board.piece_map()) > 5:
                continue
        if results.probe_wdl(board) != expected:
            raise ValueError(f"Result changed after {san} at {fen}")
        if (expected and board.halfmove_clock and board.halfmove_clock + abs(mates.probe_dtm(board)) > 100
                and board.halfmove_clock + abs(results.probe_dtz(board)) > 100):
            raise ValueError(f"Check fifty-move rule at {fen}")
        if expected < 0 and ply + 1 < len(line):
            before = mates.probe_dtm(board)
            child = board.copy(stack=False)
            child.push_uci(line[ply + 1][1])
            if before != -1 - mates.probe_dtm(child):
                raise ValueError(f"Shorter defense after {san} at {fen}")

    if goal == "Draw or win" and not board.is_game_over(claim_draw=True):
        raise ValueError("Missing draw")
    if goal == "Checkmate" and not board.is_checkmate():
        raise ValueError("Missing checkmate")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gaviota")
    parser.add_argument("syzygy")
    parser.add_argument("cache", type=Path)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    root = Path(__file__).resolve().parents[1]
    output = subprocess.check_output(["node", "--input-type=module", "-e", EXPORT], cwd=root, text=True)
    starts = plies = 0
    with chess.gaviota.open_tablebase(args.gaviota) as mates, chess.syzygy.open_tablebase(args.syzygy) as results:
        for record in output.splitlines():
            name, number, goal, side, line = json.loads(record)
            try:
                verify(goal, side, line, mates, results, args.cache)
            except Exception as error:
                raise ValueError(f"{name} {number} ({side})") from error
            starts += 1
            plies += len(line) - 1
    print(f"Verified {starts} starts and {plies} half-moves across both colors.")


if __name__ == "__main__":
    main()
