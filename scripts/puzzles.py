"""Read a Lichess puzzle CSV compressed with Zstandard and write the practice set."""
import csv
import json
import sys
from compression import zstd

buckets = [[] for _ in range(15)]
with zstd.open(sys.argv[1], "rt", encoding="utf-8", newline="") as source:
    for row in csv.DictReader(source):
        rating = int(row["Rating"])
        if not 600 <= rating < 2100:
            continue
        bucket = buckets[(rating - 600) // 100]
        if len(bucket) == 20 or int(row["Popularity"]) < 95 or int(row["NbPlays"]) < 1000:
            continue
        bucket.append(dict(id=row["PuzzleId"], rating=rating, fen=row["FEN"], moves=row["Moves"]))
        if all(len(group) == 20 for group in buckets):
            break
    else:
        raise ValueError("Insufficient puzzles for the rating bands")

print("[")
print(",\n".join("  " + json.dumps(puzzle) for group in buckets
                 for puzzle in sorted(group, key=lambda item: item["rating"])))
print("]")
