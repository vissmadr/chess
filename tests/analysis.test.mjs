import assert from "node:assert/strict";
import test from "node:test";
import { readGames } from "../src/pgn.ts";
import { findUciMove, lastMoveText, uci } from "../src/rules/index.ts";
import { readAnalysis, writeAnalysis } from "../src/ui/analysis/analysis-file.ts";
import { buildReport, decisions, summarize, practiceSet } from "../src/ui/analysis/analysis-report.ts";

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
  assert.deepEqual(decisions(games, "Alice", "white").moves.map(move => lastMoveText(move.next)), ["f3", "g4", "e5"]);
  assert.deepEqual(decisions(games, "", "black").moves.map(move => lastMoveText(move.next)), ["e5", "Qh4#", "e5"]);
  assert.throws(() => readGames("1.e4 e5 2.e5"), /game 1 at ply 3/);
  assert.throws(() => readGames("1.e4 (1.d4"), /Unclosed/);
  assert.equal(readGames("1.e4 * ".repeat(50)).length, 50);
  assert.throws(() => readGames("1.e4 * ".repeat(51)), /50 games/);
});

test("compact PGN markers end a game and comments stop at either newline", () => {
  const games = readGames("1.e4* 1.d4 ; answer\r1...d5*");
  assert.deepEqual(games.map(game => game.line.slice(1).map(lastMoveText)), [["e4"], ["d4", "d5"]]);
});

test("PGN tags decode escaped quotes and backslashes before player selection", () => {
  const player = 'A \\"quoted\\" \\\\ name';
  const pgn = '[White "' + player + '"] 1.e4 *';
  const games = readGames(pgn);
  const input = decisions(games, 'A "quoted" \\ name', "black");
  assert.equal(input.moves.length, 1);
  const scores = new Map(input.positions.map(game => [game, [{ move: game.moves[0], score: 0, mate: false }]]));
  const saved = writeAnalysis({ pgn, player, side: "black", milliseconds: 1000 }, scores);
  assert.equal(readAnalysis(saved).archive.player, 'A "quoted" \\ name');
});

function candidate(game, move, score, mate = false) {
  const legal = findUciMove(game, move);
  assert.ok(legal, move);
  return { move: legal, score, mate };
}

test("analysis grades from the player's side, accepts close alternatives and explains the threat", () => {
  const [game] = readGames(archive);
  const [, , before, after] = game.line;
  const scores = new Map([
    [before, [candidate(before, "e2e4", 0), candidate(before, "d2d4", -5), candidate(before, "g2g4", -10)]],
    [after, [candidate(after, "d8h4", -1, true)]],
  ]);
  const report = summarize(decisions([{ ...game, line: [before, after] }], "Alice", "white"), scores);
  const [exercise] = practiceSet(report, new Set());
  assert.equal(exercise.goal, "Defend");
  assert.equal(exercise.reply, "Qh4#");
  assert.equal(exercise.loss, 50);
  assert.deepEqual(exercise.answers.map(answer => uci(answer.move)), ["e2e4", "d2d4"]);
  assert.deepEqual(practiceSet(report, new Set([exercise])), []);
  assert.deepEqual(practiceSet(report, new Set(), "Endgame"), []);
  assert.equal(practiceSet(report, new Set(), "Defend").length, 1);
});

test("practice sets put the focus phase first and stop at five distinct positions", () => {
  const exercises = ["a", "b", "c", "a", "d", "e", "f"].map((key, index) => ({
    game: { key }, phase: index === 3 ? "Endgame" : "Opening", goal: "Defend",
  }));
  const report = { exercises, rows: [{ phase: "Endgame" }, { phase: "Opening" }] };
  const set = practiceSet(report, new Set());
  assert.equal(set[0], exercises[3]);
  assert.deepEqual(set.map(item => item.game.key), ["a", "b", "c", "d", "e"]);
  assert.deepEqual(practiceSet(report, new Set(), "Defend"), exercises.filter((_, i) => i !== 3).slice(0, 5));
});

test("a missed black mate becomes an exercise and checkmate needs no follow-up search", async () => {
  const games = readGames("1.f3 e5 2.g4 Nc6 * 1.f3 e5 2.g4 Qh4# 0-1");
  const input = decisions(games.map(game => ({ ...game, line: game.line.slice(-2) })), "", "black");
  let searches = 0;
  const report = await buildReport(input, async (game, milliseconds) => {
    assert.equal(milliseconds, 2000);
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
  assert.equal(practiceSet(report, new Set()).length, 1);
});

test("analysis waits for a forced search before requesting its cached replies", async () => {
  const games = readGames('[FEN "6q1/8/4R2K/8/8/8/1Q5r/7k w - - 0 1"] 1.Qxh2 Kxh2 2.Re7 *');
  const input = decisions(games, "", "white");
  const finished = new Set();
  const report = await buildReport(input, async game => {
    if (game.previous?.moves.length === 1) assert.ok(finished.has(game.previous));
    await Promise.resolve();
    finished.add(game);
    return [{ move: game.moves[0], score: 0, mate: false }];
  }, new AbortController().signal, () => {});
  assert.deepEqual([...report.scores.keys()], games[0].line);
  assert.equal(report.rows.find(row => row.phase === "Endgame").total, 1);
});

test("repeat counts use games, include good replies in the denominator and ignore repeated links", () => {
  const games = readGames([1, 2, 2, 3, 4].map(id =>
    '[Link "game-' + id + '"] 1. ' + (id === 4 ? "d4" : "f3") + ' 1-0').join("\n"));
  const scores = new Map();
  for (const { line } of games) {
    scores.set(line[0], [candidate(line[0], "d2d4", 140)]);
    scores.set(line[1], [candidate(line[1], "d7d5", lastMoveText(line[1]) === "d4" ? 140 : -145)]);
  }
  const input = decisions(games, "", "white");
  const report = summarize(input, scores);
  assert.equal(report.games, 4);
  const position = report.patterns.find(p => p.label.startsWith("Same position"));
  assert.equal(position.games, 3);
  assert.equal(position.total, 4);
  assert.equal(position.examples.length, 3);
  assert.equal(report.stats[0].surrendered, 3);
  assert.equal(report.stats[0].behind, 3);
  assert.equal(report.stats[0].behindResults.wins, 3);
  assert.equal(report.stats[0].results.wins, 4);
  assert.equal(summarize(decisions(games.slice(0, 3), "", "white"), scores).patterns.length, 0);
});

test("phase scores follow Black despite recovery and a later win by resignation", () => {
  const games = readGames('[Black "Alice"] 1.e4 e5 2.Nf3 0-1');
  const [start, before, after, end] = games[0].line;
  const scores = new Map([
    [start, [candidate(start, "d2d4", 0)]],
    [before, [candidate(before, "c7c5", -180)]],
    [after, [candidate(after, "b1c3", 180)]],
    [end, [candidate(end, "b8c6", -180)]],
  ]);
  const report = summarize(decisions(games, "Alice", "white"), scores);
  assert.equal(report.stats[0].surrendered, 1);
  assert.equal(report.stats[0].behind, 0);
  assert.equal(report.stats[0].ahead, 1);
  assert.equal(report.colors[1].wins, 1);
});

test("saved reports replay locally, in PGN order, and reject mismatched or illegal scores", async () => {
  const pgn = '[White "Alice"] 1.f3 e5 2.g4 Qh4# 0-1';
  const games = readGames(pgn);
  const report = await buildReport(decisions(games, "Alice", "black"), async (game, ms) => {
    assert.equal(ms, 1000);
    const ply = games[0].line.indexOf(game);
    if (!ply) await new Promise(resolve => setTimeout(resolve, 10));
    return [candidate(game, ["e2e4", "e7e5", "e2e4", "d8h4"][ply], ply === 3 ? -1 : 0, ply === 3)];
  }, new AbortController().signal, () => {}, 1000);
  const text = writeAnalysis({ player: "Alice", pgn, side: "black", milliseconds: 1000 }, report.scores);
  const saved = readAnalysis(text);
  assert.equal(saved.report.exercises.length, 1);
  assert.equal(saved.report.exercises[0].reply, "Qh4#");
  assert.deepEqual(saved.report.stats, report.stats);
  assert.throws(() => readAnalysis(text.replace("e2e4", "b2b8")), /Illegal/);
  const invalid = JSON.parse(text);
  invalid.positions[0][1][0].mate = true;
  assert.throws(() => readAnalysis(JSON.stringify(invalid)), /Invalid saved evaluation/);
  const missing = JSON.parse(text);
  missing.positions.pop();
  assert.throws(() => readAnalysis(JSON.stringify(missing)), /length/);
  const bad = JSON.parse(text);
  bad.positions.reverse();
  assert.throws(() => readAnalysis(JSON.stringify(bad)), /match/);
});

test("an endgame is counted once even when multiple moves give up the lead", () => {
  const games = readGames('[FEN "8/8/8/8/2k5/8/P4K2/8 w - - 32 41"] 41.a3 Kb3 42.a4 1/2-1/2');
  const scores = new Map(games[0].line.map((game, i) =>
    [game, [candidate(game, ["f2e3", "c4c5", "f2e3", "b3a4"][i], i % 2 ? -120 : 180)]]));
  const { stats } = summarize(decisions(games, "", "white"), scores);
  assert.equal(stats.length, 1);
  assert.equal(stats[0].phase, "Endgame");
  assert.equal(stats[0].surrendered, 1);
  assert.equal(stats[0].results.draws, 1);
});

test("opening pressure detects a new attack and excludes forced moves", () => {
  const games = readGames("1.e4 d5 2.exd5 Qxd5 3.Nc3 Qe5+ * ".repeat(3));
  const scores = new Map();
  for (const { line } of games) {
    for (const [ply, game] of line.entries()) {
      if (ply === 5) scores.set(game, [candidate(game, "d5a5", 0)]);
      else scores.set(game, [{ move: game.moves[0], score: ply === 6 ? 150 : 0, mate: false }]);
    }
  }
  const report = summarize(decisions(games, "", "black"), scores);
  assert.equal(report.patterns.find(p => p.label === "Queen under attack").games, 3);
  assert.equal(report.patterns.some(p => p.label === "Knight under attack"), false);
  const forced = readGames('[FEN "8/8/8/8/2k5/8/1r6/K7 w - - 0 1"] 1.Kxb2 *');
  assert.equal(decisions(forced, "", "white").moves.length, 0);
});
