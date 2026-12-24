import assert from "node:assert/strict";
import test from "node:test";
import { readGames } from "../src/pgn.ts";
import { findUciMove, lastMoveText, uci } from "../src/rules/index.ts";
import { buildReport, decisions, summarize, workoutSet } from "../src/ui/analysis/workout-report.ts";

const archive = `[White "Alice"]
[Black "Bob"]
1.f3 {[%clk 0:05:00]} e5 (1...d5 (1...c5)) 2. g4?? $4 Qh4# 0-1

[White "Cathy"]
[Black "Alice"]
1. e4 ; comment
1... e5 2. Nf3 *`;

test("PGN main lines follow the player across colors", () => {
  const games = readGames(archive);
  assert.equal(games.length, 2);
  assert.equal(games[0].line.at(-1).result, "Checkmate");
  assert.deepEqual(decisions(games, "Alice", "white").moves.map(lastMoveText), ["f3", "g4", "e5"]);
  assert.deepEqual(decisions(games, "", "black").moves.map(lastMoveText), ["e5", "Qh4#", "e5"]);
  assert.throws(() => readGames("1.e4 e5 2.e5"), /game 1 at ply 3/);
  assert.throws(() => readGames("1.e4 (1.d4"), /Unclosed/);
  assert.throws(() => readGames("1.e4 * ".repeat(41)), /40 games/);
});

function candidate(game, move, score, mate = false) {
  const legal = findUciMove(game, move);
  assert.ok(legal, move);
  return { move: legal, score, mate };
}

test("workout grades from the player's side, accepts close alternatives and explains the threat", () => {
  const [game] = readGames(archive);
  const [, , before, after] = game.line;
  const scores = new Map([
    [before, [candidate(before, "e2e4", 0), candidate(before, "d2d4", -5), candidate(before, "g2g4", -10)]],
    [after, [candidate(after, "d8h4", -1, true)]],
  ]);
  const report = summarize({ count: 1, moves: [after] }, scores);
  const [exercise] = workoutSet(report, new Set());
  assert.equal(exercise.goal, "Defend");
  assert.equal(exercise.reply, "Qh4#");
  assert.equal(exercise.loss, 50);
  assert.deepEqual(exercise.answers.map(answer => uci(answer.move)), ["e2e4", "d2d4"]);
  assert.deepEqual(workoutSet(report, new Set([exercise])), []);
  assert.deepEqual(workoutSet(report, new Set(), "Endgame"), []);
  assert.equal(workoutSet(report, new Set(), "Defend").length, 1);
});

test("a missed black mate is a workout and checkmate needs no follow-up search", async () => {
  const games = readGames("1.f3 e5 2.g4 Nc6 * 1.f3 e5 2.g4 Qh4# 0-1");
  const input = { count: 2, moves: games.map(game => game.line.at(-1)) };
  let searches = 0;
  const report = await buildReport(input, async game => {
    searches++;
    return game.position.turn === "black" ? [candidate(game, "d8h4", -1, true)] : [candidate(game, "e2e4", 0)];
  }, new AbortController().signal, () => {});
  assert.equal(searches, 3);
  assert.equal(report.exercises.length, 1);
  assert.equal(report.exercises[0].goal, "Find mate");
  assert.equal(report.rows[0].total, 2);
  await assert.rejects(buildReport(input, async () => [], AbortSignal.abort(), () => {}), { name: "AbortError" });
});

test("FEN starts, promotions and duplicate positions in a batch", () => {
  const text = '[FEN "7k/P7/8/8/8/8/8/4K3 w - - 0 42"] 42. a8=N 1/2-1/2\n';
  const games = readGames(text.repeat(2));
  const scores = new Map(games.map(({ line }) => [line[0], [candidate(line[0], "a7a8q", 900)]]));
  const report = summarize(decisions(games, "", "white"), scores);
  assert.equal(report.rows[0].phase, "Endgame");
  assert.equal(report.rows[0].misses, 2);
  assert.equal(workoutSet(report, new Set()).length, 1);
});
