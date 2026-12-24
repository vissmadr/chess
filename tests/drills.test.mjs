import assert from "node:assert/strict";
import { test } from "node:test";

import { drills, themes } from "../src/endgames/catalog.ts";
import { bestTimes, readScores } from "../src/endgames/scores.ts";
import { drillExample, drillGame, drillPosition, drillResult } from "../src/endgames/drills.ts";
import { claimDraw, createGame, uci } from "../src/rules/index.ts";
import { play } from "./fixtures.mjs";

function session(name, side = "white", index = 0) {
  const drill = drills.find(item => item.name === name);
  assert.ok(drill, name);
  return { drill, index, side };
}

test("every drill has five distinct playable positions with mirrored legal moves for Black", () => {
  const keys = new Set();
  const names = new Set();
  for (const drill of drills) {
    assert.ok(!names.has(drill.name));
    names.add(drill.name);
    assert.equal(drill.positions.length, 5);
    for (const index of drill.positions.keys()) {
      const white = drillGame({ drill, index, side: "white" });
      const black = drillGame({ drill, index, side: "black" });
      assert.equal(white.position.turn, "white");
      assert.equal(black.position.turn, "black");
      for (const game of [white, black]) {
        assert.ok(!keys.has(game.key), game.key);
        keys.add(game.key);
        assert.equal(game.result, null);
        assert.equal(game.previous, null);
        assert.equal(game.position.halfmoves, 0);
        assert.ok(game.moves.length);
      }
      const mirrored = white.moves.map(move => uci(move).replace(/[1-8]/g, rank => String(9 - Number(rank))));
      assert.deepEqual(black.moves.map(uci).sort(), mirrored.sort(), white.key);
    }
  }
  assert.throws(() => drillGame(session("Rook Mate", "white", 5)), /Missing position for Rook/);
});

test("mate drills accept either color's checkmate and reject stalemate", () => {
  for (const [side, move] of [["white", "a1a8"], ["black", "a8a1"]]) {
    const rook = session("Rook Mate", side);
    const start = drillGame(rook);
    assert.equal(drillResult(rook, start), undefined);
    const mate = play(start, move);
    assert.equal(drillResult(rook, mate), "Complete");
    assert.equal(drillResult(session("Drawn Rook Endings", side), mate), "Complete");
    assert.equal(drillResult(session("Drawn Rook Endings", mate.position.turn), mate), "Try again");
  }

  const minorPieces = session("Bishop and Knight Mate");
  const start = drillGame(minorPieces);
  assert.equal(drillResult(minorPieces, play(start, "d6e5")), "Complete");
  const stalemate = play(start, "d6f4");
  assert.equal(stalemate.result, "Stalemate");
  assert.equal(drillResult(minorPieces, stalemate), "Try again");
});

test("safe major promotions finish an attacking endgame for either side", () => {
  for (const [side, move] of [["white", "e7e8"], ["black", "e2e1"]]) {
    const pawn = session("Winning King and Pawn", side);
    const start = createGame(side === "white"
      ? "6k1/4P3/3K4/8/8/8/8/8 w - - 0 1"
      : "8/8/8/8/8/3k4/4p3/6K1 b - - 0 1");
    for (const piece of ["q", "r"]) {
      const ending = play(start, move + piece);
      assert.equal(ending.result, null);
      assert.equal(drillResult(pawn, ending), "Complete");
      assert.equal(drillResult(session("Queen Mate", side), ending), undefined);
      assert.equal(drillResult(session("Intermediate Draws", ending.position.turn), ending), undefined);
    }
    assert.equal(drillResult(pawn, play(start, move + "n")), "Try again");
  }
});

test("a hanging promotion stays live and stalemate takes precedence", () => {
  const pawn = session("Winning King and Pawn", "white", 4);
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
  assert.equal(drillResult(race, win, drillExample(race).at(-1)), "Complete");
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

test("the position determines whether a stalemate saves or spoils the exercise", () => {
  const attack = session("Queen vs Pawns");
  const defense = session("Queen vs Pawns", "white", 2);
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
  const line = drillExample(session("Advanced Wins", "white", 2));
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
  const lucena = session("Winning Rook Endings", "white", 1);
  const philidor = session("Drawn Rook Endings");
  assert.equal(drillPosition(lucena).goal, "Win");
  assert.equal(drillPosition(philidor).goal, "Draw or win");
  const bridge = play(drillGame(lucena), "e1f1", "f7g6", "f1f4", "g6g7", "d8e7", "c2e2",
    "e7d6", "e2d2", "d6e6", "d2e2", "e6d5", "e2d2", "f4d4");
  assert.equal(drillResult(lucena, bridge), undefined);
  const alternative = play(bridge, "g7h8", "d7d8q");
  assert.equal(drillResult(lucena, alternative, drillExample(lucena).at(-1)), undefined);
  assert.equal(drillResult(lucena, alternative, alternative), "Complete");
  const line = drillExample(lucena);
  assert.equal(line.at(-3).lastMove.promotion, "q");
  assert.equal(drillResult(lucena, line.at(-3), line.at(-3)), undefined);
  assert.equal(uci(line.at(-2).lastMove), "a8d8");
  assert.equal(drillResult(lucena, line.at(-1)), "Complete");
  const repeat = ["a3b3", "h2g2", "b3a3", "g2h2"];
  const position = play(drillGame(philidor), ...repeat, ...repeat);
  assert.equal(drillResult(philidor, position), undefined);
  const drawn = claimDraw(position);
  assert.equal(drawn.result, "Threefold repetition");
  assert.equal(drillResult(philidor, drawn), "Complete");
  assert.equal(drillResult(lucena, drawn), "Try again");
  assert.equal(drillResult(philidor, drawn.beforeClaim), undefined);
});

test("all six themes have complete example lines for both sides", () => {
  assert.deepEqual(themes.map(group => drills.filter(item => item.group === group).length), [6, 6, 5, 3, 4, 5]);
  assert.equal(drills.length, 29);
  for (const drill of drills) {
    for (const index of drill.positions.keys()) {
      for (const side of ["white", "black"]) {
        const selection = { drill, index, side };
        const { goal } = drillPosition(selection);
        assert.equal(goal === "Checkmate", drill.group === "Checkmates");
        if (/Winning|Wins/.test(drill.name)) assert.equal(goal, "Win", drill.name);
        if (/Drawn|Draws|Defending/.test(drill.name)) assert.equal(goal, "Draw or win", drill.name);
        const line = drillExample(selection);
        const end = line.at(-1);
        assert.equal(line[0].key, drillGame(selection).key);
        assert.ok(line.length > 1);
        for (const game of line.slice(0, -1)) {
          assert.equal(drillResult(selection, game, end), undefined, game.key);
        }
        assert.equal(drillResult(selection, end, end), "Complete", drill.name);
        if (goal === "Checkmate") assert.equal(end.result, "Checkmate");
        if (goal === "Draw or win") assert.ok(end.result && end.result !== "Checkmate");
      }
    }
  }
});

test("personal bests are per topic and respect local calendar boundaries", () => {
  const now = new Date(2026, 11, 24, 12);
  const score = (days, elapsed, name = "Rook Mate") => ({
    name, elapsed, at: new Date(2026, 11, 24 - days).getTime(),
  });
  const times = [score(0, 300), score(0, 200), score(1, 150), score(90, 50), score(89, 180, "Queen Mate")];
  assert.deepEqual(readScores(JSON.stringify(times)), times);
  assert.throws(() => readScores('[{"name":"bad"}]'), /Invalid/);
  const daily = bestTimes(times, 90, now, true);
  assert.deepEqual(daily, [times[2], times[4], times[1]]);
  assert.deepEqual(bestTimes(daily, 90, now), [times[2], times[4]]);
  assert.deepEqual(bestTimes(daily, 1, now), [times[1]]);
});
