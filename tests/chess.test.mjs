import assert from "node:assert/strict";
import { test } from "node:test";

import { parseFen, startingFen } from "../src/rules/fen.ts";
import {
  applyMove, claimDraw, createGame, drawClaim, lastMoveText, matchingMoves, movePrefixLength, notation, squareName, toFen,
} from "../src/rules/index.ts";
import { legalMoves } from "../src/rules/moves.ts";
import { advance } from "../src/rules/position.ts";
import { coordinateLabel, crossedOptions, nextTarget, stopwatch, trainingTargets } from "../src/ui/coordinate-training.ts";
import { editorDraft, movePiece, placePiece } from "../src/ui/editor-draft.ts";
import { material } from "../src/ui/material.ts";
import { fadeOpacity, updateFades } from "../src/ui/piece-transitions.ts";
import { play, uci } from "./fixtures.mjs";

function perft(position, depth) {
  const moves = legalMoves(position);
  if (depth === 1) return moves.length;
  let count = 0;
  for (const move of moves) count += perft(advance(position, move), depth - 1);
  return count;
}

const positions = [
  [startingFen, 4, 197281],
  ["r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1", 3, 97862],
  ["8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1", 4, 43238],
  ["r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1", 4, 422333],
  ["rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8", 3, 62379],
  ["r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10", 3, 89890],
  ["rnbqkbnr/p3pppp/2p5/1pPp4/3P4/8/PP2PPPP/RNBQKBNR w KQkq b6 0 4", 3, 23509],
];

for (const [fen, depth, count] of positions) {
  test(`perft depth ${depth} from ${fen}`, () => {
    const position = parseFen(fen);
    assert.equal(perft(position, depth), count);
    assert.equal(toFen(position), fen);
  });
}

test("coordinate drags fill skipped buttons only within the current row", () => {
  assert.equal(crossedOptions("12345678", "1", "8"), "2345678");
  assert.equal(crossedOptions("abcdefgh", "8", "h"), "h");
  assert.equal(crossedOptions("abcdefgh", "h", "a"), "abcdefg");
  assert.equal(crossedOptions("12345678", "a", "5"), "5");
  assert.equal(crossedOptions("12345678", "5", "5"), "");
  assert.equal(crossedOptions("abcdefgh", null, "f"), "f");
});

test("square training uses the intersection of files and ranks in board order", () => {
  const all = trainingTargets("Squares", "abcdefgh", "12345678");
  assert.deepEqual(all, Array.from({ length: 64 }, (_, i) => squareName(i)));
  assert.deepEqual(trainingTargets("Squares", "ha", "18"), ["a8", "h8", "a1", "h1"]);
  assert.deepEqual(trainingTargets("Squares", "cf", "4"), ["c4", "f4"]);
  assert.deepEqual(trainingTargets("Squares", "", "4"), []);
  assert.deepEqual(trainingTargets("Squares", "cf", ""), []);
});

test("file and rank training use only the active filter", () => {
  assert.deepEqual(trainingTargets("Files", "cf", ""), ["c", "f"]);
  assert.deepEqual(trainingTargets("Ranks", "", "48"), ["4", "8"]);
  assert.deepEqual(trainingTargets("Files", "", "4"), []);
  assert.deepEqual(trainingTargets("Ranks", "cf", ""), []);
});

test("the prompt matches exactly one square, one whole file or one whole rank", () => {
  const board = Array.from({ length: 64 }, (_, index) => index);
  const matches = (mode, prompt) => board.filter(index => coordinateLabel(mode, index) === prompt).map(squareName);
  assert.deepEqual(matches("Squares", "f4"), ["f4"]);
  assert.deepEqual(matches("Files", "f"), ["f8", "f7", "f6", "f5", "f4", "f3", "f2", "f1"]);
  assert.deepEqual(matches("Ranks", "4"), ["a4", "b4", "c4", "d4", "e4", "f4", "g4", "h4"]);
});

test("each coordinate target changes when another target is available", () => {
  assert.equal(nextTarget(["a8", "h1"], "a8"), "h1");
  assert.equal(nextTarget(["a", "f"], "f"), "a");
  assert.equal(nextTarget(["1", "8"], "1"), "8");
  assert.equal(nextTarget(["f"], "f"), "f");
  assert.throws(() => nextTarget([]), /at least one target/);
});

test("the stopwatch displays elapsed tenths across minute boundaries", () => {
  assert.equal(stopwatch(0), "00:00.0");
  assert.equal(stopwatch(59999), "00:59.9");
  assert.equal(stopwatch(60000), "01:00.0");
  assert.equal(stopwatch(3600123), "60:00.1");
});

test("malformed FEN reports the invalid field", () => {
  assert.throws(() => createGame("8/8"), /six fields/);
  assert.throws(() => createGame(startingFen.replace("pppppppp", "7")), /eight squares/);
  assert.throws(() => createGame(startingFen.replace("k", "q")), /king/);
  assert.throws(() => createGame(startingFen.replace("r", "p")), /pawn/);
  assert.throws(() => createGame(startingFen.replace(" w ", " x ")), /turn/);
  assert.throws(() => createGame(startingFen.replace("r", "1")), /castling/);
  assert.throws(() => createGame(startingFen.replace("-", "e6")), /en passant/);
  assert.throws(() => createGame(startingFen.replace("0 1", "3.5 1")), /halfmove/);
  assert.throws(() => createGame(startingFen.replace("0 1", "0 0")), /fullmove/);
  assert.throws(() => createGame("8/8/8/4k3/4K3/8/8/8 b - - 0 1"), /check/);
});

test("editing a FEN previews only the validated text and preserves an unchanged game", () => {
  const game = play(createGame(), "e2e4", "e7e5");
  const original = toFen(game.position);
  const edited = editorDraft(game, game.position, startingFen);
  assert.equal(edited.game.previous, null);
  assert.equal(edited.position, edited.game.position);
  assert.equal(toFen(edited.position), startingFen);

  const incomplete = editorDraft(game, edited.position, "8/8");
  assert.equal(incomplete.game, null);
  assert.equal(incomplete.position, edited.position);
  assert.equal(incomplete.fen, "8/8");
  assert.equal(editorDraft(game, incomplete.position, " " + original).game, game);
});

test("erasing an empty square preserves history and editing a rook clears only its castling right", () => {
  const game = play(createGame(), "e2e4");
  const unchanged = placePiece(game.position, 44, null);
  assert.equal(unchanged, game.position);
  assert.equal(editorDraft(game, unchanged).game, game);

  const edited = placePiece(game.position, 63, null);
  assert.equal(edited.castling, "Qkq");
  assert.equal(edited.enPassant, null);
  assert.equal(game.position.castling, "KQkq");
  assert.equal(game.position.enPassant, 44);
  const missingKing = placePiece(edited, 60, null);
  const invalid = editorDraft(game, missingKing);
  assert.equal(invalid.position, missingKing);
  assert.equal(invalid.game, null);
  assert.equal(invalid.fen, toFen(missingKing));
});

test("an extra pawn invalidates the draft until removed", () => {
  const game = createGame();
  const extraPawn = placePiece(game.position, 36, "P");
  const draft = editorDraft(game, extraPawn);
  assert.equal(draft.game, null);
  assert.equal(draft.position, extraPawn);
  assert.equal(editorDraft(game, game.position, draft.fen).game, null);
  assert.equal(editorDraft(game, placePiece(draft.position, 36, null)).game, game);
});

test("editor drags ignore turns and move rules while updating both squares' castling rights", () => {
  const game = createGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 12 23");
  const edited = movePiece(game.position, 0, 63);
  assert.equal(toFen(edited), "4k2r/8/8/8/8/8/8/R3K2r w Qk - 0 23");
  assert.equal(toFen(game.position), "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 12 23");
  assert.equal(movePiece(game.position, 0, 0), game.position);
});

test("editor drops replace identical pieces and work on incomplete drafts", () => {
  const game = play(createGame(), "e2e4");
  const edited = movePiece(game.position, 8, 9);
  assert.equal(toFen(edited), "rnbqkbnr/1ppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
  const missingKing = placePiece(edited, 60, null);
  const moved = movePiece(missingKing, 36, 8);
  const draft = editorDraft(game, moved);
  assert.equal(draft.game, null);
  assert.equal(draft.fen, "rnbqkbnr/Pppppppp/8/8/8/8/PPPP1PPP/RNBQ1BNR b kq - 0 1");
});

test("position changes ease only changed pieces and reverse from the current opacity", () => {
  const initial = createGame().position.squares;
  const kings = createGame("4k3/8/8/8/8/8/8/4K3 w - - 0 1").position.squares;
  const fades = [];
  updateFades(fades, initial, kings, 0, 150, null);
  assert.equal(fades.length, 30);
  for (const fade of fades) {
    assert.notEqual(fade.piece.toLowerCase(), "k");
    assert.equal(fadeOpacity(fade, 75, 150), 0.125);
    assert.equal(fadeOpacity(fade, 75, 0), 0);
  }
  updateFades(fades, kings, initial, 75, 150, null);
  assert.equal(fades.length, 30);
  for (const fade of fades) {
    assert.equal(fadeOpacity(fade, 75, 150), 0.125);
    assert.equal(fadeOpacity(fade, 225, 150), 1);
  }
});

test("placing a replacement fades both pieces while a drag fades only the displaced piece", () => {
  const initial = createGame().position;
  const placed = placePiece(initial, 0, "Q");
  const fades = [];
  updateFades(fades, initial.squares, placed.squares, 0, 150, null);
  assert.deepEqual(fades.map(fade => [fade.square, fade.piece, fade.to]), [[0, "r", 0], [0, "Q", 1]]);

  const moved = movePiece(initial, 8, 9);
  const dragFades = [];
  updateFades(dragFades, initial.squares, moved.squares, 0, 150, { from: 8, to: 9 });
  assert.deepEqual(dragFades.map(fade => [fade.square, fade.piece, fade.to]), [[9, "p", 0]]);
});

test("FEN fullmove numbers stay exact across Black's move", () => {
  const game = createGame("7k/8/8/4Q3/8/8/P7/2K5 b - - 0 9007199254740991");
  const next = play(game, "h8g8");
  const fen = "6k1/8/8/4Q3/8/8/P7/2K5 w - - 1 9007199254740992";
  assert.equal(toFen(next.position), fen);
  assert.deepEqual(parseFen(fen), next.position);
});

test("illegal input is rejected and undo preserves the entire prior position", () => {
  const start = createGame();
  for (const move of [{ from: 12, to: 28 }, { from: 52, to: 28 }, { from: 52, to: 36, promotion: "r" }]) {
    assert.equal(applyMove(start, move), null);
  }
  const game = applyMove(start, { from: 52, to: 36, capture: 0 });
  assert.equal(game.previous, start);
  assert.equal(toFen(start.position), startingFen);
  assert.equal(toFen(game.position), "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1");
  assert.equal(game.key, createGame(toFen(game.position).replace("e3", "-")).key);
});

test("typed moves round-trip the move list and coordinates for every legal move", () => {
  for (const [fen] of positions) {
    const game = createGame(fen);
    for (const move of game.moves) {
      for (const text of [notation(game, move), uci(move)]) {
        assert.deepEqual(matchingMoves(game, text), [move]);
        for (let i = 1; i <= text.length; i++) {
          assert.equal(movePrefixLength(game, text.slice(0, i)), i, text);
        }
      }
    }
  }
});

test("move prefixes end at the first character with no legal continuation", () => {
  const start = createGame();
  for (const [text, length] of [
    ["", 0], ["8", 0], ["a", 1], ["aa", 1], ["a5", 1], ["e2e", 3], ["e2e5", 3],
    ["Nxf3", 1], ["Ng1f3", 5], ["Nf3+#", 4], ["O-O", 0], ["e4q", 2],
  ]) {
    assert.equal(movePrefixLength(start, text), length, text);
  }
  assert.equal(movePrefixLength(play(start, "e2e4"), "e5"), 2);
  const castles = createGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  assert.equal(movePrefixLength(castles, "0-O-"), 4);
  assert.equal(movePrefixLength(castles, "ooo+"), 4);
  const pawn = createGame("1r5k/P7/8/8/8/8/8/6K1 w - - 0 1");
  assert.equal(movePrefixLength(pawn, "a7xb8="), 6);
  assert.equal(movePrefixLength(pawn, "a7xb8=Q+"), 8);
  assert.equal(movePrefixLength(pawn, "axb8=K"), 5);
  assert.equal(movePrefixLength(pawn, "a7b8q"), 5);
});

test("typed moves allow lowercase pieces, optional capture marks and check suffixes", () => {
  const start = createGame();
  assert.deepEqual(matchingMoves(start, "  e4 ").map(uci), ["e2e4"]);
  assert.deepEqual(matchingMoves(start, "nf3").map(uci), ["g1f3"]);
  const king = createGame("7k/8/8/8/5K2/8/P7/8 w - - 0 1");
  assert.deepEqual(matchingMoves(king, "kg5").map(uci), ["f4g5"]);
  const ep = play(start, "e2e4", "a7a5", "e4e5", "d7d5");
  for (const text of ["exd6", "ed6", "e5d6"]) assert.deepEqual(matchingMoves(ep, text).map(uci), ["e5d6"]);
  const beforeMate = play(start, "f2f3", "e7e5", "g2g4");
  assert.deepEqual(matchingMoves(beforeMate, "qh4#").map(uci), ["d8h4"]);
  assert.deepEqual(matchingMoves(play(beforeMate, "d8h4"), "e4"), []);
  for (const text of ["", "e", "e5", "Nxf3", "e2e4q", "e4 e5", "e4!!", "O-O"]) {
    assert.deepEqual(matchingMoves(start, text), []);
  }
});

test("typed moves offer legal origins and respect bishop versus b-file notation", () => {
  const knights = createGame("7k/8/8/8/8/8/8/1N3N1K w - - 0 1");
  assert.deepEqual(matchingMoves(knights, "nd2").map(uci).sort(), ["b1d2", "f1d2"]);
  assert.deepEqual(matchingMoves(knights, "nbd2").map(uci), ["b1d2"]);
  const rooks = createGame("7k/8/8/8/8/R7/8/R6K w - - 0 1");
  assert.deepEqual(matchingMoves(rooks, "r3a2").map(uci), ["a3a2"]);
  const capture = createGame("7k/8/8/8/8/2p5/1P1B4/7K w - - 0 1");
  assert.deepEqual(matchingMoves(capture, "bc3").map(uci).sort(), ["b2c3", "d2c3"]);
  assert.deepEqual(matchingMoves(capture, "bxc3").map(uci), ["b2c3"]);
  assert.deepEqual(matchingMoves(capture, "Bxc3").map(uci), ["d2c3"]);
});

test("typed castling and promotion use legal moves and require a promotion piece", () => {
  const castles = createGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  for (const text of ["O-O", "0-0", "oo", "e1g1"]) assert.deepEqual(matchingMoves(castles, text).map(uci), ["e1g1"]);
  assert.deepEqual(matchingMoves(castles, "ooo").map(uci), ["e1c1"]);
  const pawn = createGame("1r5k/P7/8/8/8/8/8/6K1 w - - 0 1");
  assert.equal(matchingMoves(pawn, "a8").length, 4);
  assert.equal(matchingMoves(pawn, "a7b8").length, 4);
  assert.deepEqual(matchingMoves(pawn, "axb8=Q+").map(uci), ["a7b8q"]);
  assert.deepEqual(matchingMoves(pawn, "a8n").map(uci), ["a7a8n"]);
});

test("both castles relocate the rook and revoke rights, including on rook capture", () => {
  const start = createGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
  const game = play(start, "e1g1", "e8c8");
  assert.equal(toFen(game.position), "2kr3r/8/8/8/8/8/8/R4RK1 w - - 2 2");
  assert.equal(lastMoveText(game), "O-O-O");
  assert.equal(play(start, "a1a8").position.castling, "Kk");
  const back = play(start, "h1h2", "h8h7", "h2h1", "h7h8");
  assert.equal(back.position.castling, "Qq");
  assert.notEqual(back.key, start.key);
});

test("cannot castle out of, across or into check", () => {
  for (const rank of ["k3r3", "k4r2", "k5r1"]) {
    const game = createGame(`${rank}/8/8/8/8/8/8/4K2R w K - 0 1`);
    assert.ok(!game.moves.map(uci).includes("e1g1"));
  }
});

test("pins, double check and attacks from a pinned knight", () => {
  const pinned = createGame("4r2k/8/8/8/8/8/4R3/4K3 w - - 0 1");
  assert.ok(!pinned.moves.map(uci).includes("e2d2"));
  const double = createGame("4r2k/8/8/8/1b6/8/8/3QK3 w - - 0 1");
  assert.ok(double.moves.every((move) => squareName(move.from) === "e1"));
  const knight = createGame("4k3/4n3/8/2K5/8/8/8/4R3 w - - 0 1");
  assert.ok(!knight.moves.map(uci).includes("c5c6"));
});

test("en passant expires, removes the bypassed pawn and cannot expose the king", () => {
  const game = play(createGame(), "e2e4", "a7a5", "e4e5", "d7d5");
  assert.notEqual(game.key, createGame(toFen(game.position).replace("d6", "-")).key);
  assert.equal(play(game, "g1f3").position.enPassant, null);
  const taken = play(game, "e5d6");
  assert.equal(lastMoveText(taken), "exd6");
  assert.equal(toFen(taken.position), "rnbqkbnr/1pp1pppp/3P4/p7/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3");
  const pinned = createGame("7k/8/8/r4pPK/8/8/8/8 w - f6 0 2");
  assert.ok(!pinned.moves.map(uci).includes("g5f6"));
  assert.equal(pinned.key, createGame(toFen(pinned.position).replace("f6", "-")).key);
});

test("promotion requires a choice, including on captures", () => {
  const game = createGame("1r5k/P7/8/8/8/8/8/6K1 w - - 0 1");
  assert.equal(applyMove(game, { from: 8, to: 0 }), null);
  for (const choice of ["q", "r", "n", "b"]) {
    assert.equal(play(game, "a7a8" + choice).position.squares[0][0], choice.toUpperCase());
    assert.equal(play(game, "a7b8" + choice).position.squares[0][1], choice.toUpperCase());
  }
  assert.equal(lastMoveText(play(game, "a7b8q")), "axb8=Q+");
});

test("mate, stalemate and insufficient material stop play", () => {
  const mate = play(createGame(), "f2f3", "e7e5", "g2g4", "d8h4");
  assert.equal(lastMoveText(mate), "Qh4#");
  assert.equal(mate.result, "Checkmate");
  assert.equal(mate.moves.length, 0);
  assert.equal(createGame("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").result, "Stalemate");
  for (const rank of ["8", "N7", "B7", "B1b5"]) {
    assert.equal(createGame(`7k/8/8/8/8/8/${rank}/7K w - - 0 1`).result, "Insufficient material");
  }
  assert.equal(createGame("7k/8/8/8/8/8/NN6/7K w - - 0 1").result, null);
});

test("threefold repetition is claimable and fivefold is automatic", () => {
  const cycle = ["g1f3", "g8f6", "f3g1", "f6g8"];
  const second = play(createGame(), ...cycle);
  assert.equal(claimDraw(second), null);
  const before = play(second, ...cycle.slice(0, 3));
  assert.equal(uci(drawClaim(before).intended), "f6g8");
  const drawn = claimDraw(before);
  assert.equal(drawn.position, before.position);
  assert.equal(drawn.previous, before.previous);
  assert.equal(drawn.beforeClaim, before);
  assert.equal(lastMoveText(drawn), lastMoveText(before));
  const third = play(before, "f6g8");
  assert.equal(third.result, null);
  assert.equal(claimDraw(third).result, "Threefold repetition");
  assert.equal(claimDraw(third).moves.length, 0);
  assert.equal(play(third, ...cycle, ...cycle).result, "Fivefold repetition");
});

test("50 and 75 moves are separate thresholds and mate takes precedence", () => {
  const start = (clock) => createGame(`7k/8/5KQ1/8/8/8/8/8 w - - ${clock} 50`);
  assert.equal(drawClaim(start(98)), null);
  assert.ok(drawClaim(start(99)).intended);
  assert.equal(start(100).claim, "Fifty-move rule");
  assert.equal(start(150).result, "75-move rule");
  assert.equal(play(start(149), "g6g7").result, "Checkmate");
  const onlyPawnMoves = createGame("8/8/8/8/8/8/P1k5/K7 w - - 99 50");
  assert.ok(onlyPawnMoves.moves.length);
  assert.equal(drawClaim(onlyPawnMoves), null);
});

test("practice starts after the setup move and replays a legal solution", async () => {
  const { puzzleLine } = await import("../src/ui/puzzle.ts");
  const puzzle = {
    id: "0339N",
    fen: "4r1k1/p3Nppp/1n2p3/3q4/8/P1Q1PP2/6PP/2R3K1 b - - 5 26",
    moves: "e8e7 c3c8 b6c8 c1c8 d5d8 c8d8 e7e8 d8e8",
  };
  const line = puzzleLine(puzzle);
  assert.equal(line[0].position.turn, "white");
  assert.deepEqual(line.map(game => uci(game.lastMove)), puzzle.moves.split(" "));
  assert.throws(() => puzzleLine({ ...puzzle, moves: "e8e7" }), /Incomplete/);
  assert.throws(() => puzzleLine({ ...puzzle, moves: "a1a2" }), /Invalid move/);
});

test("material follows captures in the selected line, including en passant", () => {
  const game = play(createGame(), "e2e4", "a7a6", "e4e5", "d7d5", "e5d6");
  assert.deepEqual(material(game).white, { captures: ["p"], advantage: 1 });
  assert.deepEqual(material(game.previous).white, { captures: [], advantage: 0 });
  const reply = material(play(game, "c7d6"));
  assert.deepEqual(reply.black.captures, ["P"]);
  assert.equal(reply.white.advantage, 0);
});

test("material counts starting pieces and promotions separately from captures", () => {
  const game = createGame("1r5k/P7/8/8/8/8/8/7K w - - 0 1");
  assert.deepEqual(material(game).black, { captures: [], advantage: 4 });
  assert.deepEqual(material(play(game, "a7b8q")).white, { captures: ["r"], advantage: 9 });
});
