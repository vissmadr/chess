import type { DatabaseSync } from "node:sqlite";
import { maxChartBars } from "../src/progress.ts";
import type { Period } from "../src/progress.ts";

function monthActivity(db: DatabaseSync, now: Date) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() / 1000;
  return db.prepare(`
    SELECT CAST(strftime('%d', at, 'unixepoch', 'localtime') AS INTEGER) AS day,
      sum(puzzles) AS puzzles, sum(clean) AS solved, sum(drills) AS drills,
      sum(repertoire) AS repertoire, sum(coordinates) AS coordinates
    FROM (
      SELECT at, 1 AS puzzles, clean, 0 AS drills, 0 AS repertoire, 0 AS coordinates FROM puzzle_attempts WHERE at >= :start AND at < :end
      UNION ALL SELECT at, 0, 0, 1, 0, 0 FROM completed_drills WHERE at >= :start AND at < :end
      UNION ALL SELECT at, 0, 0, 0, 1, 0 FROM repertoire_lines WHERE at >= :start AND at < :end
      UNION ALL SELECT at, 0, 0, 0, 0, correct + missed FROM coordinates WHERE at >= :start AND at < :end
    ) GROUP BY day ORDER BY day
  `).all({ start: from, end: to });
}

function trainingChart(db: DatabaseSync, period: Period, now: Date) {
  if (period === "Calendar") return [];
  let { from, to } = periodBounds(period === "All time" ? "Today" : "7 days", now);
  if (period === "All time") {
    const bounds = db.prepare(`
      SELECT min(at) AS first, max(at) AS last FROM (
        SELECT min(at) AS at FROM puzzle_attempts
        UNION ALL SELECT max(at) FROM puzzle_attempts
        UNION ALL SELECT min(at) FROM completed_drills
        UNION ALL SELECT max(at) FROM completed_drills
        UNION ALL SELECT min(at) FROM repertoire_lines
        UNION ALL SELECT max(at) FROM repertoire_lines
      )
    `).get();
    const first = bounds?.first;
    const last = bounds?.last;
    if (typeof first === "number") from = periodBounds("Today", new Date(first * 1000)).from;
    if (typeof last === "number" && last >= to) to = periodBounds("Today", new Date(last * 1000)).to;
  }

  // Round the span for DST, then step by local dates so each boundary stays at midnight.
  const days = Math.round((to - from) / 86400);
  const daysPerBar = Math.ceil(days / maxChartBars[period]);
  const counts = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved,
      (SELECT count(*) FROM completed_drills WHERE at >= :start AND at < :end) AS drills,
      (SELECT count(*) FROM repertoire_lines WHERE at >= :start AND at < :end) AS repertoire
    FROM puzzle_attempts WHERE at >= :start AND at < :end
  `);
  const bars = [];
  const date = new Date(from * 1000);
  while (from < to) {
    const next = Math.min(to, date.setDate(date.getDate() + daysPerBar) / 1000);
    bars.push({ from, to: next, ...counts.get({ start: from, end: next }) });
    from = next;
  }
  return bars;
}

export function periodBounds(period: Period, now: Date) {
  if (period === "All time") return { from: 0, to: Number.MAX_SAFE_INTEGER };
  const year = now.getFullYear();
  const month = now.getMonth();
  const day = now.getDate();
  const first = period === "7 days" ? day - 6 : day;
  return {
    from: new Date(year, month, first).getTime() / 1000,
    to: new Date(year, month, day + 1).getTime() / 1000,
  };
}

export function readStats(db: DatabaseSync, period: Period, now = new Date()) {
  const { from, to } = periodBounds(period, now);
  const activity = period === "Calendar" ? monthActivity(db, now) : [];
  const chart = trainingChart(db, period, now);
  const puzzles = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved,
      count(*) FILTER (WHERE repeated) AS repeats,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM puzzle_attempts WHERE at >= ? AND at < ?
  `).get(from, to);
  const topics = db.prepare(`
    SELECT q.topic, count(*) AS attempts, count(*) FILTER (WHERE a.clean) AS solved,
      coalesce(round(avg(a.elapsed_ms) FILTER (WHERE a.clean)), 0) AS averageMs
    FROM puzzle_attempts a JOIN programs p ON p.id = a.program
    JOIN program_puzzles q ON q.program = a.program AND q.slot = a.step % p.size
    WHERE a.at >= ? AND a.at < ? GROUP BY q.topic ORDER BY attempts DESC, q.topic
  `).all(from, to);
  const completions = db.prepare(`
    SELECT (SELECT count(*) FROM completed_drills WHERE at >= :start AND at < :end) AS drills,
      (SELECT count(*) FROM repertoire_lines WHERE at >= :start AND at < :end) AS repertoire
  `).get({ start: from, end: to });
  const coordinates = db.prepare(`
    SELECT side, sum(correct) AS correct, sum(missed) AS missed,
      coalesce(max(60000.0 * correct / elapsed_ms) FILTER (WHERE elapsed_ms >= 30000), 0) AS best
    FROM coordinates WHERE at >= ? AND at < ? GROUP BY side
  `).all(from, to);
  return { puzzles, topics, ...completions, coordinates, activity, chart };
}
