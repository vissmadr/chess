import assert from "node:assert/strict";
import { test } from "node:test";

import { squareName } from "../src/board-position.ts";
import { chooseReply, createSearchRequest } from "../src/computer/search.ts";
import { parseFen, startingFen, toFen } from "../src/rules/fen.ts";
import { applyMove, claimDraw, createGame, drawClaim, lastMoveText } from "../src/rules/game.ts";
import { legalMoves } from "../src/rules/moves.ts";
import { advance } from "../src/rules/position.ts";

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

function uci(move) {
  return squareName(move.from) + squareName(move.to) + (move.promotion ?? "");
}

function play(game, ...moves) {
  for (const text of moves) {
    const move = game.moves.find((candidate) => uci(candidate) === text);
    assert.ok(move, `${text} illegal from ${toFen(game.position)}`);
    game = applyMove(game, move);
    assert.ok(game);
  }
  return game;
}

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

test("each difficulty finds mate in one and leaves the input game intact", () => {
  const game = play(createGame(), "f2f3", "e7e5", "g2g4");
  for (const difficulty of ["easy", "normal", "hard"]) {
    const reply = chooseReply({ game, difficulty });
    assert.equal(uci(reply.move), "d8h4");
    assert.equal(applyMove(game, reply.move).result, "Checkmate");
  }
  assert.equal(game.result, null);
});

test("the computer can claim a draw in a lost position", () => {
  const game = createGame("7k/8/5K2/5Q2/8/8/8/8 b - - 100 51");
  assert.deepEqual(chooseReply({ game, difficulty: "normal" }), { claim: true });
});

test("the computer avoids giving the opponent an intended fifty-move claim", () => {
  const game = createGame("7k/8/8/2Q5/8/8/2P5/2K5 w - - 98 50");
  assert.ok(drawClaim(play(game, "c5g1")).intended);
  const reply = chooseReply({ game, difficulty: "normal" });
  assert.ok(reply.move);
  const next = applyMove(game, reply.move);
  assert.ok(next);
  assert.equal(next.position.halfmoves, 0);
});

test("the computer converts queen and rook endgames against a lone king", () => {
  for (const piece of ["Q", "R"]) {
    let game = createGame(`8/8/8/3k4/8/3K4/8/${piece}7 w - - 0 1`);
    for (let ply = 0; ply < 60 && !game.result; ply++) {
      const { move } = chooseReply({ game, difficulty: "normal" });
      assert.ok(move);
      game = applyMove(game, move);
      assert.ok(game);
    }
    assert.equal(game.result, "Checkmate", `Endgame with ${piece}`);
    assert.equal(game.position.turn, "black");
  }
});

test("worker requests retain repetition history since the last pawn move or capture", () => {
  const cycle = ["g8f6", "g1f3", "f6g8", "f3g1"];
  const game = play(createGame(), "e2e4", ...cycle, ...cycle.slice(0, 3));
  const request = structuredClone(createSearchRequest(game, "normal"));
  let first = request.game;
  while (first.previous) first = first.previous;
  assert.equal(uci(first.lastMove), "e2e4");
  let originalStart = game;
  while (originalStart.previous) originalStart = originalStart.previous;
  assert.equal(toFen(originalStart.position), startingFen);
  assert.deepEqual(drawClaim(request.game), drawClaim(game));
  const next = applyMove(request.game, drawClaim(request.game).intended);
  assert.equal(next.claim, "Threefold repetition");
});
