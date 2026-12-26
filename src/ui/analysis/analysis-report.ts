import type { Evaluate, Candidate } from "../../engines/types.ts";
import type { RecordedGame } from "../../pgn.ts";
import { applyMove, lastMoveText, uci } from "../../rules/index.ts";
import type { Color, Game, LegalMove } from "../../rules/index.ts";
import { chances } from "../scores.ts";
import { recurringPatterns } from "./analysis-patterns.ts";

const phases = ["Opening", "Middlegame", "Endgame"] as const;
export const goals = ["Find mate", "Keep the advantage", "Defend", "Improve the position"] as const;
type Goal = typeof goals[number];
type Phase = typeof phases[number];
export type Selection = { record: RecordedGame; side: Color; byPhase: Record<Phase, Game[]> };
export type Decision = { source: Selection; phase: Phase; game: Game; played: LegalMove; next: Game };
export type Scores = Map<Game, readonly Candidate[]>;
export type Exercise = {
  game: Game;
  source: Selection;
  phase: Phase;
  goal: Goal;
  played: string;
  answers: Candidate[];
  loss: number;
  reply: string;
};

function points(game: Game, side: Color, best?: Candidate) {
  const [white, black] = chances(game, best);
  return 50 + (side === "white" ? white - black : black - white) / 2;
}

function phaseOf(game: Game): Phase {
  const pieces = game.position.squares.flat().filter(piece => piece && !/[pPkK]/.test(piece));
  if (pieces.length <= 4) return "Endgame";
  return game.position.fullmove <= 10n ? "Opening" : "Middlegame";
}

export function decisions(games: readonly RecordedGame[], player: string, side: Color) {
  const selected: Selection[] = [];
  const moves: Decision[] = [];
  const links = new Set<string>();
  for (const record of games) {
    const color = player ? (record.white === player ? "white" : record.black === player ? "black" : null) : side;
    if (!color || (record.link && links.has(record.link))) continue;
    if (record.link) links.add(record.link);
    const source: Selection = { record, side: color, byPhase: { Opening: [], Middlegame: [], Endgame: [] } };
    selected.push(source);
    for (const next of record.line.slice(1)) {
      const { previous: game, lastMove: played } = next;
      if (!game || !played) throw new Error("Missing analysis move.");
      const phase = phaseOf(game);
      source.byPhase[phase].push(next);
      if (game.position.turn === color && game.moves.length > 1) moves.push({ source, phase, game, played, next });
    }
  }
  // Both the search queue and saved evaluations follow PGN order.
  const positions = selected.flatMap(({ record }) => record.line.filter(game => !game.result));
  return { selected, moves, positions };
}

export async function buildReport(input: ReturnType<typeof decisions>, evaluate: Evaluate,
  signal: AbortSignal, progress: (done: number, total: number) => void, milliseconds = 2000) {
  const scores: Scores = new Map(input.positions.map(game => [game, []]));
  // Keep forced moves and their successors together so one search supplies the whole sequence.
  const groups: Game[][] = [];
  for (const game of input.positions) {
    const group = groups.at(-1);
    if (group && game.previous?.moves.length === 1 && group.at(-1) === game.previous) group.push(game);
    else groups.push([game]);
  }
  const queue = groups.values();
  const total = input.positions.length;
  let done = 0;
  progress(done, total);
  async function search() {
    for (const group of queue) {
      for (const game of group) {
        signal.throwIfAborted();
        const candidates = await evaluate(game, milliseconds, signal);
        signal.throwIfAborted();
        if (!candidates.length) throw new Error("No engine evaluation.");
        scores.set(game, candidates);
        progress(++done, total);
      }
    }
  }
  const workers = Math.min(6, navigator.hardwareConcurrency || 1, groups.length);
  await Promise.all(Array.from({ length: workers }, search));
  return summarize(input, scores);
}

function results(games: readonly Selection[]) {
  const counts = { wins: 0, losses: 0, draws: 0 };
  for (const { record, side } of games) {
    if (record.result === "1/2-1/2") counts.draws++;
    if (record.result !== "1-0" && record.result !== "0-1") continue;
    const winner = record.result === "1-0" ? "white" : "black";
    if (winner === side) counts.wins++;
    else counts.losses++;
  }
  return counts;
}

function phaseStats(phase: Phase, selected: Selection[], scores: Scores, misses: readonly Exercise[]) {
  const reached: Selection[] = [];
  let ahead = 0;
  const behind: Selection[] = [];
  const enteredAhead: Selection[] = [];
  let surrendered = 0;
  for (const source of selected) {
    const { byPhase, side } = source;
    const moves = byPhase[phase];
    const start = moves[0]?.previous;
    const end = moves.at(-1);
    if (!start || !end) continue;
    reached.push(source);
    const entry = points(start, side, scores.get(start)?.[0]);
    const exit = points(end, side, scores.get(end)?.[0]);
    if (entry >= 60) enteredAhead.push(source);
    if (exit >= 60) ahead++;
    if (exit <= 40) behind.push(source);

    // Count a lost lead once, even if the opponent gives it back later.
    let leading = entry >= 60;
    for (const move of moves) {
      const after = points(move, side, scores.get(move)?.[0]);
      if (leading && after <= 50 && move.previous?.position.turn === side && move.previous.moves.length > 1) {
        surrendered++;
        break;
      }
      if (after >= 60) leading = true;
      if (after <= 50) leading = false;
    }
  }
  const costly = new Set(misses.filter(item => item.phase === phase && item.loss >= 10).map(item => item.source));
  return {
    phase, reached: reached.length, results: results(reached), costly: costly.size, surrendered,
    ahead, behind: behind.length, behindResults: results(behind),
    enteredAhead: enteredAhead.length, converted: results(enteredAhead).wins,
  };
}

export function summarize(input: ReturnType<typeof decisions>, scores: Scores) {
  const { selected, moves } = input;
  const rows = phases.map(phase => ({ phase, total: 0, misses: 0, loss: 0 }));
  const exercises: Exercise[] = [];
  for (const { game, played, next, source, phase } of moves) {
    const candidates = scores.get(game);
    const best = candidates?.[0];
    const row = rows.find(row => row.phase === phase);
    if (!row || !candidates || !best) throw new Error("Incomplete analysis report.");
    row.total++;
    const side = game.position.turn;
    const baseline = points(game, side, best);
    const response = scores.get(next)?.[0];
    const move = uci(played);
    const loss = baseline - points(next, side, response);
    if (loss < 5 || next.result === "Checkmate" || uci(best.move) === move) continue;
    const winningMate = best.mate && baseline === 100;
    const answers = candidates.filter(candidate => uci(candidate.move) !== move
      && (!winningMate || candidate.mate) && baseline - points(game, side, candidate) < 3);
    row.misses++;
    row.loss += loss;
    const continuation = response && applyMove(next, response.move);
    if (!continuation && !next.result) throw new Error("Missing analysis reply.");
    const reply = continuation ? lastMoveText(continuation) : next.result ?? "";
    const goal = winningMate ? "Find mate" : baseline >= 70 ? "Keep the advantage"
      : baseline < 40 || response?.mate ? "Defend" : "Improve the position";
    exercises.push({ game, source, phase, goal, played: lastMoveText(next), answers, loss, reply });
  }
  rows.sort((a, b) => b.loss / (b.total || 1) - a.loss / (a.total || 1));
  exercises.sort((a, b) => b.loss - a.loss);
  const stats = phases.map(phase => phaseStats(phase, selected, scores, exercises)).filter(row => row.reached);
  const colors = (["white", "black"] as const).map(side => ({
    side, ...results(selected.filter(game => game.side === side)),
  }));
  const patterns = recurringPatterns(moves, exercises, scores);
  return { games: selected.length, rows, exercises, colors, stats, patterns, scores };
}

export type Report = ReturnType<typeof summarize>;

export function practiceSet(report: Report, solved: ReadonlySet<Exercise>, topic?: Phase | Goal) {
  const pending = report.exercises.filter(item => !solved.has(item) && (!topic || topic === item.phase || topic === item.goal));
  if (topic) return distinctPositions(pending);

  const focus = report.rows.find(row => pending.some(item => item.phase === row.phase))?.phase;
  pending.sort((a, b) => Number(b.phase === focus) - Number(a.phase === focus));
  return distinctPositions(pending);
}

export function distinctPositions(items: readonly Exercise[]) {
  const selected: Exercise[] = [];
  for (const item of items) {
    if (selected.some(other => other.game.key === item.game.key)) continue;
    selected.push(item);
    if (selected.length === 5) break;
  }
  return selected;
}
