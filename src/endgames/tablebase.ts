import { applyMove, applyUciMove, claimDraw, colorOf, drawClaim } from "../rules/index.ts";
import type { Game } from "../rules/index.ts";

type Outcome = "win" | "draw" | "loss";
type Reply = { next: Game; outcome: Outcome };

let distances: Uint8Array | undefined;

async function threePieceData(url: string, signal: AbortSignal) {
  if (distances) return distances;
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error("Missing three-piece table.");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  const data = new Uint8Array(await new Response(stream).arrayBuffer());
  if (data.length !== 88 * 64 * 64 * 2) throw new Error("Invalid three-piece table.");
  distances = data;
  return data;
}

// scripts/three-piece.py stores a distance for each pair of kings and turn.
// Flip Black's pawn to White, number from a1, and fold files e-h onto d-a.
function mateDistance(game: Game, data: Uint8Array) {
  const board = game.position.squares.flat();
  const extra = board.findIndex(piece => piece && piece.toLowerCase() !== "k");
  const piece = board[extra];
  if (!piece) throw new Error("Missing third piece.");
  const white = colorOf(piece) === "white";
  const flip = (white ? 56 : 0) ^ (extra % 8 >= 4 ? 7 : 0);
  const square = extra ^ flip;
  const offset = { p: -4, r: 24, q: 56 }[piece.toLowerCase()];
  if (offset === undefined) throw new Error("Unexpected third piece.");
  const index = offset + Math.floor(square / 8) * 4 + square % 8;
  const attacker = board.indexOf(white ? "K" : "k") ^ flip;
  const defender = board.indexOf(white ? "k" : "K") ^ flip;
  const defending = game.position.turn !== colorOf(piece);
  const distance = data[((index * 64 + attacker) * 64 + defender) * 2 + Number(defending)];
  if (distance === undefined) throw new Error("Missing mate distance.");
  return defending ? -distance : distance;
}

function threePieceReply(game: Game, data: Uint8Array): Reply | undefined {
  const distance = mateDistance(game, data);
  // A pawn push can reset the clock. Use Syzygy near the fifty-move limit.
  if (game.position.halfmoves + Math.abs(distance) > 100) return;
  const outcome = distance > 0 ? "win" : distance < 0 ? "loss" : "draw";
  if (outcome !== "win") {
    const draw = claimDraw(game);
    if (draw) return { next: draw, outcome: "draw" };
  }
  let best: Game | undefined;
  for (const move of game.moves) {
    const next = applyMove(game, move);
    if (!next) throw new Error("Invalid three-piece move.");
    const mate = next.result === "Checkmate";
    const after = next.result ? 0 : mateDistance(next, data);
    if (distance === 0) {
      if (mate || after !== 0) continue;
      if (next.result) return { next, outcome };
      if (!best || next.moves.length < best.moves.length) best = next;
    } else if (distance === 1 ? mate : after === Math.sign(distance) - distance) {
      if (distance > 0 && drawClaim(next)) continue;
      return { next, outcome };
    }
  }
  if (best) return { next: best, outcome };
}

function result(category: unknown): Outcome | undefined {
  if (category === "win" || category === "loss" || category === "draw") return category;
  if (category === "blessed-loss" || category === "cursed-win") return "draw";
}

// Lichess orders moves best first. Each child is evaluated for the other side.
export function tablebaseReply(game: Game, data: unknown): Reply {
  if (!data || typeof data !== "object" || !("category" in data) || !("moves" in data)
    || !Array.isArray(data.moves)) throw new Error("Invalid tablebase response.");
  const outcome = result(data.category);
  if (!outcome) throw new Error("Uncertain tablebase result.");
  const claim = claimDraw(game);
  if (claim && outcome !== "win") return { next: claim, outcome: "draw" };

  const target = outcome === "win" ? "loss" : outcome === "loss" ? "win" : "draw";
  let best: Game | undefined;
  let longest = 0;
  const moves: unknown[] = data.moves;
  for (const move of moves) {
    if (!move || typeof move !== "object" || !("category" in move) || !("uci" in move)
      || typeof move.uci !== "string") throw new Error("Invalid tablebase move.");
    if (result(move.category) !== target) continue;
    const next = applyUciMove(game, move.uci);
    if (!next) throw new Error("Illegal tablebase move.");
    if (outcome === "win") {
      if ((next.result && next.result !== "Checkmate") || drawClaim(next)) continue;
      return { next, outcome };
    }
    if (outcome === "draw") return { next, outcome };
    // When every move loses, prefer the longest forced mate where known.
    const distance = "dtm" in move && typeof move.dtm === "number" ? move.dtm : 0;
    if (!best || distance > longest) {
      longest = distance;
      best = next;
    }
  }
  if (best) return { next: best, outcome };
  if (claim) return { next: claim, outcome: "draw" };
  throw new Error("No proven tablebase reply.");
}

export async function probe(game: Game, localUrl: string, signal: AbortSignal): Promise<Reply> {
  const pieces = game.position.squares.flat().filter(Boolean).length;
  if (pieces === 3) {
    const reply = threePieceReply(game, await threePieceData(localUrl, signal));
    if (reply) return reply;
  }
  const fen = game.key.replaceAll(" ", "_") + "_" + game.position.halfmoves + "_1";
  const response = await fetch("https://tablebase.lichess.ovh/standard?fen=" + fen,
    { signal, credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error("Tablebase HTTP " + response.status);
  return tablebaseReply(game, await response.json());
}
