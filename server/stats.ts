import type { DatabaseSync } from "node:sqlite";
import { maxChartBars } from "../src/progress.ts";
import type { Period, SummaryPeriod } from "../src/progress.ts";

function monthActivity(db: DatabaseSync, now: Date) {
  const from = new Date(now.getFullYear(), now.getMonth(), 1).getTime() / 1000;
  const to = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime() / 1000;
  const counts: number[] = Array(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()).fill(0);
  const rows = db.prepare(`
    SELECT CAST(strftime('%d', at, 'unixepoch', 'localtime') AS INTEGER) AS day, count(*) AS puzzles
    FROM puzzle_attempts WHERE at >= ? AND at < ? GROUP BY day
  `);
  for (const row of rows.iterate(from, to)) counts[Number(row.day) - 1] = Number(row.puzzles);
  return { counts };
}

function trainingChart(db: DatabaseSync, period: SummaryPeriod, now: Date) {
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
        UNION ALL SELECT min(at) FROM coordinates
        UNION ALL SELECT max(at) FROM coordinates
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
    SELECT (SELECT count(*) FROM completed_drills WHERE at >= :start AND at < :end) AS drills,
      (SELECT count(*) FROM repertoire_lines WHERE at >= :start AND at < :end) AS repertoire,
      attempts, solved, correct, missed
    FROM (
      SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved
      FROM puzzle_attempts WHERE at >= :start AND at < :end
    ) CROSS JOIN (
      SELECT coalesce(sum(correct), 0) AS correct, coalesce(sum(missed), 0) AS missed
      FROM coordinates WHERE at >= :start AND at < :end
    )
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

export function periodBounds(period: SummaryPeriod, now: Date) {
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
  if (period === "Calendar") return monthActivity(db, now);
  const { from, to } = periodBounds(period, now);
  const chart = trainingChart(db, period, now);
  const puzzles = db.prepare(`
    SELECT count(*) AS attempts, count(*) FILTER (WHERE clean) AS solved,
      count(*) FILTER (WHERE repeated) AS repeats,
      coalesce(round(avg(elapsed_ms) FILTER (WHERE clean)), 0) AS averageMs
    FROM puzzle_attempts WHERE at >= ? AND at < ?
  `).get(from, to);
  const totals = db.prepare(`
    SELECT (SELECT count(*) FROM completed_drills WHERE at >= :start AND at < :end) AS drills,
      (SELECT count(*) FROM repertoire_lines WHERE at >= :start AND at < :end) AS repertoire,
      (SELECT coalesce(sum(correct + missed), 0) FROM coordinates WHERE at >= :start AND at < :end) AS coordinates
  `).get({ start: from, end: to });
  return { puzzles, ...totals, chart };
}
