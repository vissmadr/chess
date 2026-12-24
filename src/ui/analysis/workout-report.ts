import type { Analyze, Candidate } from "../../engines/types.ts";
import type { RecordedGame } from "../../pgn.ts";
import { applyMove, lastMoveText, uci } from "../../rules/index.ts";
import type { Color, Game } from "../../rules/index.ts";
import { chances } from "./scores.ts";

const phases = ["Opening", "Middlegame", "Endgame"] as const;
export const goals = ["Find mate", "Keep the advantage", "Defend", "Improve the position"] as const;
type Goal = typeof goals[number];
type Phase = typeof phases[number];
export type Exercise = {
  game: Game;
  phase: Phase;
  goal: Goal;
  played: string;
  answers: Candidate[];
  loss: number;
  reply: string;
};

function phaseOf(game: Game): Phase {
  const pieces = game.position.squares.flat().filter(piece => piece && !/[pPkK]/.test(piece));
  if (pieces.length <= 4) return "Endgame";
  return game.position.fullmove <= 10n ? "Opening" : "Middlegame";
}

function points(game: Game, side: Color, best?: Candidate) {
  const [white, black] = chances(game, best);
  return 50 + (side === "white" ? white - black : black - white) / 2;
}

export function decisions(games: readonly RecordedGame[], player: string, side: Color) {
  const moves: Game[] = [];
  let count = 0;
  for (const game of games) {
    const selected = player ? (game.white === player ? "white" : game.black === player ? "black" : null) : side;
    if (!selected) continue;
    count++;
    for (const next of game.line.slice(1)) {
      if (next.previous?.position.turn === selected && next.previous.moves.length > 1) moves.push(next);
    }
  }
  return { count, moves };
}

export async function buildReport(input: ReturnType<typeof decisions>, analyze: Analyze,
  signal: AbortSignal, progress: (done: number, total: number) => void) {
  const scores = new Map<Game, readonly Candidate[]>();
  for (const move of input.moves) {
    if (move.previous) scores.set(move.previous, []);
    if (!move.result) scores.set(move, []);
  }
  const queue = [...scores.keys()];
  let done = 0;
  progress(done, scores.size);
  async function search() {
    while (queue.length) {
      signal.throwIfAborted();
      const game = queue.pop();
      if (!game) return;
      const candidates = await analyze(game, 250, signal);
      signal.throwIfAborted();
      if (!candidates.length) throw new Error("No engine evaluation.");
      scores.set(game, candidates);
      progress(++done, scores.size);
    }
  }
  const workers = Math.min(6, navigator.hardwareConcurrency || 1, queue.length);
  await Promise.all(Array.from({ length: workers }, search));
  return summarize(input, scores);
}

export function summarize(input: ReturnType<typeof decisions>, scores: Map<Game, readonly Candidate[]>) {
  const rows = phases.map(phase => ({ phase, total: 0, misses: 0, loss: 0 }));
  const exercises: Exercise[] = [];
  for (const next of input.moves) {
    const game = next.previous;
    if (!game || !next.lastMove) throw new Error("Missing workout position.");
    const candidates = scores.get(game);
    const best = candidates?.[0];
    const phase = phaseOf(game);
    const row = rows.find(row => row.phase === phase);
    if (!row || !candidates || !best) throw new Error("Incomplete workout analysis.");
    row.total++;
    const side = game.position.turn;
    const baseline = points(game, side, best);
    const response = scores.get(next)?.[0];
    const loss = baseline - points(next, side, response);
    if (loss < 5 || next.result === "Checkmate" || uci(best.move) === uci(next.lastMove)) continue;
    const played = uci(next.lastMove);
    const winningMate = best.mate && baseline === 100;
    const answers = candidates.filter(candidate => uci(candidate.move) !== played
      && (!winningMate || candidate.mate) && baseline - points(game, side, candidate) < 3);
    row.misses++;
    row.loss += loss;
    const continuation = response && applyMove(next, response.move);
    if (!continuation && !next.result) throw new Error("Missing workout reply.");
    const reply = continuation ? lastMoveText(continuation) : next.result ?? "";
    const goal = winningMate ? "Find mate" : baseline >= 70 ? "Keep the advantage"
      : baseline < 40 || response?.mate ? "Defend" : "Improve the position";
    exercises.push({ game, phase, goal, played: lastMoveText(next), answers, loss, reply });
  }
  rows.sort((a, b) => b.loss / (b.total || 1) - a.loss / (a.total || 1));
  exercises.sort((a, b) => b.loss - a.loss);
  return { games: input.count, rows, exercises };
}

export type Report = ReturnType<typeof summarize>;

export function workoutSet(report: Report, solved: ReadonlySet<Exercise>, topic?: Phase | Goal) {
  const seen = new Set<string>();
  const pending = report.exercises.filter(item => !solved.has(item) && (!topic || topic === item.phase || topic === item.goal));
  const focus = topic ?? report.rows.find(row => pending.some(item => item.phase === row.phase))?.phase;
  pending.sort((a, b) => Number(b.phase === focus) - Number(a.phase === focus));
  return pending.filter(item => {
    if (seen.has(item.game.key)) return false;
    seen.add(item.game.key);
    return true;
  }).slice(0, 5);
}
