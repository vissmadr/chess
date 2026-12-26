import assert from "node:assert/strict";
import { test } from "node:test";

import { drills, themes } from "../src/endgames/catalog.ts";
import {
  createDrillPicker, drillGame, drillPosition, drillResult, heldDraw, variantCount,
} from "../src/endgames/drills.ts";
import { claimDraw, createGame, lastMoveText, uci } from "../src/rules/index.ts";
import { drillExample } from "./endgame-lines.mjs";
import { play } from "./fixtures.mjs";

function session(name, index = 0, variant = 0) {
  const drill = drills.find(item => item.name === name);
  assert.ok(drill, name);
  return { drill, index, variant };
}

test("topics shuffle independently and exhaust positions and their variants before repeating", () => {
  const pick = createDrillPicker();
  const drills = [session("Rook Mate").drill, session("Winning King and Pawn").drill];
  const previous = new Map();
  const seen = new Map();
  for (let round = 0; round < 8; round++) {
    for (const drill of drills) {
      const positions = new Set();
      for (const _ of drill.positions) {
        const selection = pick(drill);
        const { index, variant } = selection;
        assert.notEqual(index, previous.get(drill));
        previous.set(drill, index);
        positions.add(index);
        const base = drillPosition(selection);
        if (round % variantCount(base.placement) === 0) seen.set(base, new Set());
        assert.ok(!seen.get(base).has(variant));
        seen.get(base).add(variant);
        assert.equal(drillGame(selection).key, drillExample(selection)[0].key);
      }
      assert.equal(positions.size, drill.positions.length);
    }
  }
  assert.throws(() => drillGame(session("Rook Mate", 5)), /Missing position for Rook/);
  assert.throws(() => drillGame(session("Winning King and Pawn", 0, 2)), /Invalid endgame variant/);
});

test("White must deliver mate and avoid stalemate", () => {
  const rook = session("Rook Mate");
  const mate = play(drillGame(rook), "a1a8");
  assert.equal(drillResult(rook, mate), "Complete");
  assert.equal(drillResult(session("Drawn Rook Endings"), mate), "Complete");
  const lost = play(createGame(), "f2f3", "e7e5", "g2g4", "d8h4");
  assert.equal(drillResult(session("Drawn Rook Endings"), lost), "Try again");

  const minorPieces = session("Bishop and Knight Mate");
  const start = drillGame(minorPieces);
  assert.equal(drillResult(minorPieces, play(start, "d6e5")), "Complete");
  const stalemate = play(start, "d6f4");
  assert.equal(stalemate.result, "Stalemate");
  assert.equal(drillResult(minorPieces, stalemate), "Try again");
});

test("only White’s safe major promotions finish an attacking endgame", () => {
  const pawn = session("Winning King and Pawn");
  const start = createGame("6k1/4P3/3K4/8/8/8/8/8 w - - 0 1");
  for (const piece of ["q", "r"]) {
    const ending = play(start, "e7e8" + piece);
    assert.equal(ending.result, null);
    assert.equal(drillResult(pawn, ending), "Complete");
    assert.equal(drillResult(session("Queen Mate"), ending), undefined);
    assert.equal(drillResult(session("Intermediate Draws"), ending), undefined);
  }
  assert.equal(drillResult(pawn, play(start, "e7e8n")), "Try again");
  const black = createGame("8/8/8/8/8/3k4/4p3/6K1 b - - 0 1");
  assert.equal(drillResult(pawn, play(black, "e2e1q")), "Try again");
});

test("the rook pawn corner earns credit only after eight White moves", () => {
  for (const variant of [0, 1]) {
    const selection = session("Bishop", 1, variant);
    const start = drillGame(selection);
    assert.equal(drillResult(selection, start), undefined);
    const move = variant ? "g1h1" : "b1a1";
    assert.equal(drillResult(selection, play(start, move)), undefined);
    const eighth = createGame(start.key + " 0 8");
    assert.equal(drillResult(selection, play(eighth, move)), "Complete");
  }
  const bishop = session("Bishop", 1);
  assert.equal(drillResult(bishop, createGame("8/8/8/8/2bk4/8/p7/K7 w - - 0 36")), "Complete");
  for (const placement of ["8/8/8/8/2bk4/8/p7/K7", "8/8/8/8/3k4/8/p7/K7"]) {
    assert.equal(drillResult(bishop, createGame(placement + " w - - 0 8")), undefined);
    assert.equal(drillResult(bishop, createGame(placement + " w - - 0 9")), "Complete");
  }
  for (const placement of ["8/8/8/8/1b6/p1k5/8/K7", "8/8/8/8/2b5/ppk5/8/K7"]) {
    assert.equal(drillResult(bishop, createGame(placement + " b - - 0 8")), undefined);
  }
});

test("holding eight moves needs a favorable reply search and cannot hide a promotion", () => {
  const draw = session("Drawn King and Pawn");
  const board = move => createGame(`8/8/8/4p3/4k3/8/8/4K3 b - - 0 ${move}`);
  const game = board(8);
  const next = play(game, "e4d4");
  assert.equal(heldDraw(draw, board(7), play(board(7), "e4d4"), 0), false);
  assert.equal(heldDraw(draw, game, next, 25), true);
  assert.equal(heldDraw(draw, game, next, 26), false);
  assert.equal(heldDraw(draw, game, next, undefined), false);
  assert.equal(heldDraw(session("Winning King and Pawn"), game, next, 0), false);
  const lost = createGame("8/8/8/8/8/2bk4/p7/2K5 b - - 0 8");
  for (const piece of ["q", "r"]) {
    const promoted = play(lost, "a2a1" + piece);
    assert.equal(heldDraw(draw, lost, promoted, 0), false);
    assert.equal(drillResult(draw, promoted), "Try again");
  }
  const hanging = play(createGame("8/8/8/8/8/4k3/pK6/8 b - - 0 8"), "a2a1q");
  assert.equal(drillResult(draw, hanging), undefined);
  assert.equal(drillResult(draw, play(hanging, "b2a1")), "Complete");
});

test("a hanging promotion stays live and stalemate takes precedence", () => {
  const pawn = session("Winning King and Pawn", 4);
  const hanging = play(createGame("8/4Pk2/8/8/8/8/8/K7 w - - 0 1"), "e7e8q");
  assert.equal(drillResult(pawn, hanging), undefined);
  assert.equal(drillResult(pawn, play(hanging, "f7e8")), "Try again");
  const start = drillGame(pawn);
  assert.equal(play(start, "c7c8q").result, "Stalemate");
  assert.equal(drillResult(pawn, play(start, "c7c8q")), "Try again");
  assert.equal(drillResult(pawn, play(start, "c7c8r")), "Complete");
});

test("pawn races require an answer to every reply including counterpromotion", () => {
  const race = session("Intermediate Wins");
  const win = play(drillGame(race), "d6d7", "g3g2", "d7d8q");
  assert.equal(drillResult(race, win), undefined);
  assert.equal(drillResult(race, win, true), "Complete");
  const tied = play(createGame("8/4P2k/8/8/8/8/6p1/K7 w - - 0 1"), "e7e8q");
  assert.equal(drillResult(race, tied), undefined);
});

test("taking the last pawn only finishes if the rook survives", () => {
  const rook = session("Rook vs Pawns");
  const safe = createGame("1k6/8/8/8/1p6/4K3/8/1R6 w - - 0 1");
  const hanging = createGame("8/8/8/1k6/1p6/4K3/8/1R6 w - - 0 1");
  assert.equal(drillResult(rook, play(safe, "b1b4")), "Complete");
  assert.equal(drillResult(rook, play(hanging, "b1b4")), undefined);
});

test("a bare king can still claim a draw before the exercise awards a win", () => {
  const rook = session("Rook vs Pawns");
  const move = clock => play(createGame(`k7/8/8/8/8/4K3/8/1R6 w - - ${clock} 50`), "b1c1");
  assert.equal(drillResult(rook, move(97)), "Complete");
  const claimable = move(98);
  assert.equal(drillResult(rook, claimable), undefined);
  assert.equal(drillResult(rook, claimDraw(claimable)), "Try again");
});

test("the position determines whether a stalemate saves or spoils the exercise", () => {
  const attack = session("Queen vs Pawns");
  const defense = session("Queen vs Pawns", 2);
  const stalemate = drillExample(defense).at(-1);
  assert.equal(stalemate.result, "Stalemate");
  assert.equal(drillResult(defense, stalemate), "Complete");
  assert.equal(drillResult(attack, stalemate), "Try again");
});

test("the knight uses the opponent's pawn to force mate", () => {
  const knight = session("Knight vs Pawns");
  const start = drillGame(knight);
  const waiting = play(start, "d2f1");
  assert.deepEqual(waiting.moves.map(uci), ["h3h2"]);
  const mate = play(waiting, "h3h2", "f1g3");
  assert.equal(mate.result, "Checkmate");
  assert.equal(drillResult(knight, mate), "Complete");
  assert.equal(drillPosition(knight).goal, "Win");
  assert.equal(drillPosition({ ...knight, index: 1 }).goal, "Draw or win");
  const conversion = drillPosition({ ...knight, index: 2 });
  assert.equal(conversion.goal, "Win");
  assert.equal(conversion.placement.replace(/[^a-z]/gi, "").split("").sort().join(""), "KNPkpp");
});

test("the triangulation example returns the move to the other king", () => {
  const line = drillExample(session("Advanced Wins", 2));
  assert.deepEqual(line[0].position.squares, line[5].position.squares);
  assert.notEqual(line[0].position.turn, line[5].position.turn);
});

test("the f-pawn frees the rook and taking the a-pawn allows a skewer", () => {
  const rook = session("Winning Rook Endings");
  const skewer = play(drillGame(rook), "f5f6", "g7f7", "a8h8", "a1a7", "h8h7", "f7g6");
  assert.equal(drillResult(rook, skewer), undefined);
  assert.equal(drillResult(rook, play(skewer, "h7a7")), "Complete");
});

test("Lucena requires a win while Philidor accepts a claimed draw", () => {
  const lucena = session("Winning Rook Endings", 1);
  const philidor = session("Drawn Rook Endings");
  assert.equal(drillPosition(lucena).goal, "Win");
  assert.equal(drillPosition(philidor).goal, "Draw or win");
  const bridge = play(drillGame(lucena), "e1f1", "f7g6", "f1f4", "g6g7", "d8e7", "c2e2",
    "e7d6", "e2d2", "d6e6", "d2e2", "e6d5", "e2d2", "f4d4");
  assert.equal(drillResult(lucena, bridge), undefined);
  const alternative = play(bridge, "g7h8", "d7d8q");
  assert.equal(drillResult(lucena, alternative), undefined);
  assert.equal(drillResult(lucena, alternative, true), "Complete");
  const line = drillExample(lucena);
  assert.equal(line.at(-3).lastMove.promotion, "q");
  assert.equal(drillResult(lucena, line.at(-3), true), undefined);
  assert.equal(uci(line.at(-2).lastMove), "a8d8");
  assert.equal(drillResult(lucena, line.at(-1)), "Complete");
  const repeat = ["a3b3", "h2g2", "b3a3", "g2h2"];
  const position = play(drillGame(philidor), ...repeat, ...repeat);
  assert.equal(drillResult(philidor, position), undefined);
  const drawn = claimDraw(position);
  assert.equal(drawn.result, "Threefold repetition");
  assert.equal(drillResult(philidor, drawn), "Complete");
  assert.equal(drillResult(lucena, drawn), "Try again");
});

test("opposition requires protecting the promotion square, and mirroring preserves underpromotion", () => {
  const mirrored = drillExample(session("Winning King and Pawn", 4, 1));
  assert.equal(lastMoveText(mirrored[1]), "f8=R");
  const selection = session("Winning King and Pawn", 1);
  const line = drillExample(selection);
  assert.deepEqual(line.slice(1).map(lastMoveText), ["Kf6", "Kf8", "e6", "Ke8", "e7", "Kd7", "Kf7", "Kd6", "e8=Q"]);
  const premature = play(line[6], "e7e8q");
  assert.equal(drillResult(selection, premature), undefined);
  assert.equal(drillResult(selection, play(premature, "d7e8")), "Try again");
  assert.equal(drillResult(selection, line.at(-1)), "Complete");
});

function originalSquares(game, variant) {
  let rows = game.position.squares;
  if (variant % 2) rows = rows.map(row => row.toReversed());
  if ([2, 3, 6, 7].includes(variant)) rows = rows.toReversed();
  if (variant >= 4) rows = rows.map((_, column) => rows.map(row => row[column]));
  return rows;
}

test("every randomized board has a playable reference line to its goal", () => {
  assert.deepEqual(themes.map(group => drills.filter(item => item.group === group).length), [6, 6, 5, 3, 4, 5]);
  assert.equal(new Set(drills.map(drill => drill.name)).size, 29);
  const keys = new Set();
  for (const drill of drills) {
    for (const [index, { goal, placement }] of drill.positions.entries()) {
      assert.equal(goal === "Checkmate", drill.group === "Checkmates");
      if (/Winning|Wins/.test(drill.name)) assert.equal(goal, "Win", drill.name);
      if (/Drawn|Draws|Defending/.test(drill.name)) assert.equal(goal, "Draw or win", drill.name);
      const original = drillExample({ drill, index, variant: 0 });
      assert.equal(original[0].key, placement + " w - -");
      for (let variant = 0; variant < variantCount(placement); variant++) {
        const selection = { drill, index, variant };
        const line = drillExample(selection);
        const end = line.at(-1);
        assert.equal(line[0].position.turn, "white");
        assert.ok(!keys.has(line[0].key), line[0].key);
        keys.add(line[0].key);
        assert.equal(line.length, original.length);
        for (const [ply, game] of line.entries()) {
          assert.deepEqual(originalSquares(game, variant), original[ply].position.squares);
          assert.equal(game.moves.length, original[ply].moves.length);
          if (game !== end) assert.equal(drillResult(selection, game), undefined, game.key);
        }
        // Model a forced mate report at the independently verified winning endpoint.
        assert.equal(drillResult(selection, end, true), "Complete", drill.name);
        if (goal === "Checkmate") assert.equal(end.result, "Checkmate");
        if (goal === "Draw or win") assert.ok(end.result && end.result !== "Checkmate");
      }
    }
  }
  assert.ok(keys.size >= 572);
});
