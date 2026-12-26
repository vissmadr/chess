import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";

import config from "../public/config/board.json" with { type: "json" };
import { createGame, squareName, toFen } from "../src/rules/index.ts";
import { dim } from "../src/ui/board/brightness.ts";
import { parseBoardConfig } from "../src/ui/board/config.ts";
import {
  coordinateLabel, crossedOptions, nextTarget, scoreTarget, stopwatch, trainingTargets,
} from "../src/ui/coordinate-training.ts";
import { editFen, editorDraft, editPgn, movePiece, placePiece } from "../src/ui/editor-draft.ts";
import { material } from "../src/ui/material.ts";
import { boardPointAt, squareAt, squareCenter as center } from "../src/ui/board/geometry.ts";
import { readModels } from "../src/ui/board/three/models.ts";
import { createBoardPointer } from "../src/ui/board/pointer.ts";
import { createPieceTransitions } from "../src/ui/board/piece-transitions.ts";
import { play } from "./fixtures.mjs";

test("brightness rounds each channel and keeps transparency unchanged", () => {
  assert.equal(dim("#ff0f00bd", 60), "#990900bd");
  assert.equal(dim("#ff0f00", 90), "#e60e00");
  assert.equal(dim("#ff0f00bd", 100), "#ff0f00bd");
});

test("board settings validate the shipped file and allow the previous promotion default", () => {
  assert.deepEqual(parseBoardConfig(config), config);
  const animation = { ...config.animation, moveDurationMs: 0 };
  delete animation.promotionDurationMs;
  const parsed = parseBoardConfig({ ...config, animation });
  assert.equal(parsed.animation.promotionDurationMs, 380);
  assert.equal(parsed.animation.moveDurationMs, 0);
});

test("board settings reject unknown fields, unsafe timer delays, invalid colors and sizes", () => {
  assert.throws(() => parseBoardConfig({ ...config, extra: {} }), /board.extra/);
  for (const [section, key, value] of [
    ["input", "pickupDelayMs", 2 ** 31], ["animation", "slide", 50],
    ["animation", "promotionDurationMs", null], ["animation", "moveDurationMs", -1],
    ["appearance", "lightSquareColor", "#888"], ["appearance", "moveDotRadiusPercent", 51],
  ]) {
    const invalid = { ...config, [section]: { ...config[section], [key]: value } };
    assert.throws(() => parseBoardConfig(invalid), new RegExp(section + "\\." + key));
  }
});

test("tilted board bounds map every projected square center and reject the margins", () => {
  for (const degrees of [22, 34, 42]) {
    const width = 581.5;
    const height = width * Math.cos(degrees * Math.PI / 180);
    const left = 20.25, top = 60.5 + (width - height) / 2;
    const canvas = { getBoundingClientRect: () => ({ top, left, width, height }) };
    for (let index = 0; index < 64; index++) {
      const { x, y } = center(index);
      const point = boardPointAt(canvas, left + x * width / 8, top + y * height / 8);
      assert.equal(squareAt(point), index);
    }
    assert.equal(squareAt(boardPointAt(canvas, left + 10, top - 1)), null);
    assert.equal(squareAt(boardPointAt(canvas, left + 10, top + height + 1)), null);
  }
});

test("3D models have indexed triangles and unit normals for all six pieces", () => {
  const file = readFileSync(new URL("../src/ui/board/three/staunton.bin", import.meta.url));
  const data = file.buffer.slice(file.byteOffset, file.byteOffset + file.length);
  const { vertices, indices, ranges } = readModels(data);
  assert.deepEqual([...ranges.keys()].sort(), ["B", "K", "N", "P", "Q", "R"]);
  for (let i = 3; i < vertices.length; i += 6) {
    assert.ok(Math.abs(Math.hypot(vertices[i], vertices[i + 1], vertices[i + 2]) - 32767) < 1);
  }
  for (const { first, count } of ranges.values()) {
    assert.ok(count > 3 && first + count <= indices.length);
    assert.equal(count % 3, 0);
    const triangles = indices.subarray(first, first + count);
    assert.equal(Math.min(...triangles.map(index => vertices[index * 6 + 1])), 0);
  }
  indices[0] = vertices.length / 6;
  assert.throws(() => readModels(data), /vertex index/);
});

function flippedPointer() {
  const captures = new Set();
  const layer = {
    setPointerCapture: id => captures.add(id),
    hasPointerCapture: id => captures.has(id),
    releasePointerCapture: id => captures.delete(id),
    setAttribute() {},
    removeAttribute() {},
  };
  const canvas = { getBoundingClientRect: () => ({ top: 4.5, left: 10.5, width: 400, height: 400 }) };
  const pickups = [];
  const cancellations = [];
  const pointer = createBoardPointer({
    config, canvas: () => canvas, flipped: () => true, reducedMotion: () => true,
    piece: index => index === 63 ? "R" : null, pickup: index => pickups.push(index), requestDraw() {},
    cancel: () => cancellations.push(pointer.release()),
  });
  const event = { pointerId: 2, isPrimary: true, button: 0, buttons: 1, currentTarget: layer, clientX: 35.5, clientY: 29.5 };
  return { pointer, event, pickups, captures, cancellations };
}

test("a flipped drag uses the release point and releases capture once, even outside the board", () => {
  const { pointer, event, pickups, captures } = flippedPointer();
  assert.equal(pointer.start(event, 8), 63);
  pointer.move({ ...event, clientX: 36.5 });
  assert.equal(pointer.frame(0), undefined);
  pointer.move({ ...event, clientX: 85.5 });
  assert.equal(pointer.frame(0).target, 62);
  assert.equal(pointer.release({ ...event, pointerId: 3 }), undefined);
  const release = pointer.release({ ...event, type: "pointerup", clientX: 410.5 });
  assert.equal(release.previousSelection, 8);
  assert.equal(release.destination, null);
  assert.deepEqual(release.start, { x: 8, y: 0.5 });
  assert.deepEqual(pickups, [63]);
  assert.equal(captures.size, 0);
  assert.equal(pointer.release(event), undefined);
});

test("pressing the right button cancels a left drag before either button is released", () => {
  const { pointer, event, captures, cancellations } = flippedPointer();
  assert.equal(pointer.start({ ...event, button: 2, buttons: 2 }, null), undefined);
  pointer.start(event, null);
  const target = { ...event, clientX: 85.5 };
  pointer.move(target);
  pointer.move({ ...target, button: 2, buttons: 3 });
  assert.equal(cancellations.length, 1);
  assert.equal(cancellations[0].destination, null);
  assert.deepEqual(cancellations[0].start, { x: 1.5, y: 0.5 });
  assert.equal(captures.size, 0);
  assert.equal(pointer.frame(0), undefined);
  assert.equal(pointer.release({ ...target, type: "pointerup", buttons: 0 }), undefined);
});

test("a reply preserves the pickup timer and a right click cancels it", context => {
  context.mock.timers.enable({ apis: ["setTimeout"] });
  const { pointer, event, pickups, captures, cancellations } = flippedPointer();
  const delay = config.input.pickupDelayMs;
  pointer.start(event, 8);
  context.mock.timers.tick(delay / 2);
  pointer.keepSource(63);
  context.mock.timers.tick(delay / 2);
  assert.deepEqual(pickups, [63]);
  pointer.release();

  pointer.start(event, 8);
  pointer.keepSource(63);
  pointer.move({ ...event, button: 2, buttons: 3 });
  context.mock.timers.tick(delay);
  assert.deepEqual(pickups, [63]);
  assert.equal(cancellations[0].previousSelection, null);
  assert.equal(captures.size, 0);
  assert.equal(pointer.active(), false);
});

test("a reply keeps the source drag and discards any earlier selection or destination press", () => {
  const { pointer, event, captures } = flippedPointer();
  pointer.start(event, 8);
  const target = { ...event, clientX: 85.5 };
  pointer.move(target);
  pointer.keepSource(63);
  assert.equal(pointer.frame(0).piece, "R");
  assert.equal(captures.size, 1);
  const release = pointer.release({ ...target, type: "pointerup", buttons: 0 });
  assert.equal(release.previousSelection, null);
  assert.equal(release.destination, 62);

  pointer.start(target, 63);
  pointer.keepSource(63);
  assert.equal(captures.size, 0);
  assert.equal(pointer.release({ ...target, type: "pointerup", buttons: 0 }), undefined);
});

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

test("missed coordinates get extra weight until three consecutive correct answers", t => {
  let draw = 0;
  t.mock.method(Math, "random", () => draw);
  const scores = new Map();
  const targets = ["a8", "h1", "f4"];

  function answer(correct) {
    scores.set("a8", scoreTarget(scores.get("a8"), correct));
  }

  function checkWeight(weight) {
    const boundary = weight / (weight + 1);
    draw = boundary - .001;
    assert.equal(nextTarget(targets, "f4", scores), "a8");
    draw = boundary + .001;
    assert.equal(nextTarget(targets, "f4", scores), "h1");
  }

  answer(true);
  checkWeight(1);
  answer(false);
  checkWeight(5);
  answer(true);
  checkWeight(3);
  answer(true);
  checkWeight(2);
  answer(true);
  checkWeight(1);
  answer(false);
  checkWeight(5);
  assert.deepEqual(scores.get("a8"), { correct: 4, missed: 2, streak: 0 });
  draw = 0;
  assert.equal(nextTarget(targets, "a8", scores), "h1");
  assert.equal(nextTarget(["h1", "f4"], "h1", scores), "f4");
  assert.equal(nextTarget(["a8"], "a8", scores), "a8");
});

test("the stopwatch displays elapsed tenths across minute boundaries", () => {
  assert.equal(stopwatch(0), "00:00.0");
  assert.equal(stopwatch(59999), "00:59.9");
  assert.equal(stopwatch(60000), "01:00.0");
  assert.equal(stopwatch(3600123), "60:00.1");
});

test("editing a FEN previews only the validated text and preserves an unchanged game", () => {
  const startingFen = toFen(createGame().position);
  const game = play(createGame(), "e2e4", "e7e5");
  const original = editorDraft([game.previous.previous, game.previous, game]);
  const edited = editFen(original, game.position, startingFen);
  assert.equal(edited.line[0].previous, null);
  assert.equal(edited.position, edited.line[0].position);
  assert.equal(toFen(edited.position), startingFen);

  const incomplete = editFen(original, edited.position, "8/8");
  assert.equal(incomplete.invalid, "fen");
  assert.equal(incomplete.position, edited.position);
  assert.equal(incomplete.fen, "8/8");
  assert.equal(editFen(original, incomplete.position, " " + original.fen).line, original.line);
});

test("erasing an empty square preserves history and editing a rook clears only its castling right", () => {
  const game = play(createGame(), "e2e4");
  const unchanged = placePiece(game.position, 44, null);
  assert.equal(unchanged, game.position);
  assert.equal(editFen(editorDraft([game]), unchanged).line[0], game);

  const edited = placePiece(game.position, 63, null);
  assert.equal(edited.castling, "Qkq");
  assert.equal(edited.enPassant, null);
  assert.equal(game.position.castling, "KQkq");
  assert.equal(game.position.enPassant, 44);
  const missingKing = placePiece(edited, 60, null);
  const invalid = editFen(editorDraft([game]), missingKing);
  assert.equal(invalid.position, missingKing);
  assert.equal(invalid.invalid, "fen");
  assert.equal(invalid.fen, toFen(missingKing));
});

test("an extra pawn invalidates the draft until removed", () => {
  const game = createGame();
  const extraPawn = placePiece(game.position, 36, "P");
  const draft = editFen(editorDraft([game]), extraPawn);
  assert.equal(draft.invalid, "fen");
  assert.equal(draft.position, extraPawn);
  assert.equal(editFen(editorDraft([game]), game.position, draft.fen).invalid, "fen");
  assert.equal(editFen(editorDraft([game]), placePiece(draft.position, 36, null)).line[0], game);
});

test("editor drags ignore turns and move rules while updating both squares' castling rights", () => {
  const game = createGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 12 23");
  const edited = movePiece(game.position, 0, 63);
  assert.equal(toFen(edited), "4k2r/8/8/8/8/8/8/R3K2r w Qk - 0 23");
  assert.equal(toFen(game.position), "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 12 23");
  assert.equal(movePiece(game.position, 0, 0), game.position);
  assert.equal(movePiece(game.position, 0, 60).castling, "k");
});

test("editor drops replace identical pieces and work on incomplete drafts", () => {
  const game = play(createGame(), "e2e4");
  const edited = movePiece(game.position, 8, 9);
  assert.equal(toFen(edited), "rnbqkbnr/1ppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
  const missingKing = placePiece(edited, 60, null);
  const moved = movePiece(missingKing, 36, 8);
  const draft = editFen(editorDraft([game]), moved);
  assert.equal(draft.invalid, "fen");
  assert.equal(draft.fen, "rnbqkbnr/Pppppppp/8/8/8/8/PPPP1PPP/RNBQ1BNR b kq - 0 1");
});

test("the editor replays one PGN main line and exports the displayed moves through mate", () => {
  const start = editorDraft([createGame()]);
  assert.equal(start.pgn, "");
  const draft = editPgn(start, "1.f3 {[%clk 0:05:00]} e5 (1...d5 (1...c5)) 2.g4?? $4 ; comment\r2...Qh4# 0-1");
  assert.equal(draft.invalid, null);
  assert.equal(draft.line.length, 5);
  assert.equal(draft.fen, toFen(play(createGame(), "f2f3", "e7e5", "g2g4", "d8h4").position));
  assert.equal(editorDraft(draft.line).pgn, "1. f3 e5 2. g4 Qh4# 0-1");
  assert.equal(editorDraft(draft.line.slice(0, 4)).pgn, "1. f3 e5 2. g4 *");
  for (const text of ["1. e5", "1.e4* 1.d4*", '1.e4 [Event "Second"] 1.d4', "1. e4 ("]) {
    const invalid = editPgn(draft, text);
    assert.equal(invalid.invalid, "pgn");
    assert.equal(invalid.pgn, text);
    assert.equal(invalid.position, draft.position);
    assert.equal(invalid.fen, draft.fen);
  }
});

test("PGN preserves custom positions and numbers Black's first move without hidden setup moves", () => {
  const first = play(createGame("8/8/8/8/2k5/8/P4K2/8 w - - 32 41"), "a2a3");
  const setup = editorDraft([first]);
  assert.equal(editPgn(setup, setup.pgn).fen, setup.fen);
  const draft = editorDraft([first, play(first, "c4b3")]);
  assert.equal(draft.pgn, `[SetUp "1"]\n[FEN "${setup.fen}"]\n\n41... Kb3 *`);
  const loaded = editPgn(setup, draft.pgn);
  assert.equal(loaded.fen, draft.fen);
  assert.equal(loaded.line.length, 2);
  assert.equal(editFen(draft, draft.position, setup.fen).pgn, setup.pgn);
});

test("PGN restores repetitions even when the final FEN matches a standalone position", () => {
  const text = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8 *";
  const original = editorDraft([createGame(toFen(createGame().position).replace("0 1", "8 5"))]);
  const draft = editPgn(original, text);
  assert.equal(draft.fen, original.fen);
  assert.equal(draft.line.at(-1).repetitionCount, 3);
});

const timing = { ...config.animation, moveDurationMs: 150, captureDurationMs: 300, promotionDurationMs: 380 };

test("position changes ease only changed pieces and reverse from the current opacity", () => {
  const initial = createGame().position.squares;
  const kings = createGame("4k3/8/8/8/8/8/8/4K3 w - - 0 1").position.squares;
  const transitions = createPieceTransitions(center, () => timing);
  transitions.change(initial, kings, null, 0);
  const leaving = transitions.frame(60).movingPieces;
  assert.equal(leaving.length, 30);
  for (const move of leaving) {
    assert.notEqual(move.piece.toLowerCase(), "k");
    assert.equal(move.opacity, 0.125);
  }
  transitions.change(kings, initial, null, 60);
  const returning = transitions.frame(60).movingPieces;
  assert.equal(returning.length, 30);
  for (const move of returning) assert.equal(move.opacity, 0.125);
  assert.equal(transitions.frame(180).active, false);
  const instant = createPieceTransitions(center, () => ({ ...timing, moveDurationMs: 0 }));
  instant.change(initial, kings, null, 0);
  assert.equal(instant.frame(0).active, false);
});

test("placing a replacement fades both pieces while a drag fades only the displaced piece", () => {
  const initial = createGame().position;
  const placed = placePiece(initial, 0, "Q");
  const transitions = createPieceTransitions(center, () => timing);
  transitions.change(initial.squares, placed.squares, null, 0);
  const replacement = transitions.frame(0).movingPieces;
  assert.deepEqual(replacement.map(m => [m.piece, m.opacity]), [["r", 1], ["Q", 0]]);
  assert.equal(replacement[1].hiddenSquare, 0);
  transitions.reset();

  const moved = movePiece(initial, 8, 9);
  transitions.change(initial.squares, moved.squares, { from: 8, to: 9, start: center(8) }, 0);
  const drag = transitions.frame(0).movingPieces;
  assert.deepEqual(drag.map(m => [m.position, m.opacity]), [[center(9), 1], [center(8), undefined]]);
  assert.equal(drag[1].hiddenSquare, 9);
});

test("castling slides both pieces until the same frame and resetting stops all motion", () => {
  const game = play(createGame("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"), "e1g1");
  const transitions = createPieceTransitions(center, () => timing);
  transitions.play(game, undefined, 0);
  assert.deepEqual(transitions.frame(0).movingPieces, [
    { piece: "K", position: center(60), hiddenSquare: 62 },
    { piece: "R", position: center(63), hiddenSquare: 61 },
  ]);
  assert.equal(transitions.frame(150).active, false);
  transitions.play(game, undefined, 200);
  transitions.reset();
  assert.equal(transitions.frame(210).active, false);
});

test("a capture promotion shows the pawn until arrival and the promoted piece on contact from the picker", () => {
  const game = play(createGame("1r5k/P7/8/8/8/8/8/6K1 w - - 0 1"), "a7b8q");
  const transitions = createPieceTransitions(center, () => timing);
  transitions.play(game, undefined, 0);
  const start = transitions.frame(0);
  assert.equal(start.movingPieces[0].piece, "P");
  assert.equal(start.promotion, null);
  assert.ok(start.impact.progress < 0);
  const landed = transitions.frame(150);
  assert.equal(landed.impact.piece, "r");
  assert.equal(landed.movingPieces[0].piece, "Q");
  assert.equal(landed.promotion.progress, 0);
  assert.equal(transitions.frame(530).active, false);
  transitions.play(game, center(1), 600);
  assert.equal(transitions.frame(600).promotion.progress, 0);
});

test("en passant breaks the captured pawn on its square and zero durations stay idle", () => {
  const game = play(createGame(), "e2e4", "a7a5", "e4e5", "d7d5", "e5d6");
  const transitions = createPieceTransitions(center, () => timing);
  transitions.play(game, undefined, 0);
  assert.equal(transitions.frame(100).impact.square, 27);
  const instant = createPieceTransitions(center, () => ({ ...timing, moveDurationMs: 0, captureDurationMs: 0 }));
  instant.play(game, undefined, 0);
  assert.equal(instant.frame(0).active, false);
});

test("material follows captures in the selected line, including en passant", () => {
  const start = createGame();
  const game = play(start, "e2e4", "a7a6", "e4e5", "d7d5", "e5d6");
  assert.deepEqual(material(game, start).white, { captures: ["p"], advantage: 1 });
  assert.deepEqual(material(game.previous, start).white, { captures: [], advantage: 0 });
  assert.deepEqual(material(game, game).white, { captures: [], advantage: 1 });
  const reply = material(play(game, "c7d6"), game);
  assert.deepEqual(reply.white.captures, []);
  assert.deepEqual(reply.black.captures, ["P"]);
  assert.equal(reply.white.advantage, 0);
});

test("material counts starting pieces and promotions separately from captures", () => {
  const game = createGame("1r5k/P7/8/8/8/8/8/7K w - - 0 1");
  assert.deepEqual(material(game, game).black, { captures: [], advantage: 4 });
  assert.deepEqual(material(play(game, "a7b8q"), game).white, { captures: ["r"], advantage: 9 });
});
