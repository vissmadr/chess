import type { DatabaseSync } from "node:sqlite";
import { currentHourStart, maxChartBars } from "../src/progress.ts";
import type { Period } from "../src/progress.ts";

function chartIntervals(db: DatabaseSync, period: Period, now: Date) {
  if (period === "Today") {
    const hours = maxChartBars.Today;
    const start = currentHourStart(now) / 1000 - (hours - 1) * 3600;
    return Array.from({ length: hours }, (_, index) => {
      const from = start + index * 3600;
      return { from, to: from + 3600 };
    });
  }

  let { from, to } = periodBounds(period === "All time" ? "Today" : period, now);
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
  const bars = [];
  const date = new Date(from * 1000);
  while (from < to) {
    const next = Math.min(to, date.setDate(date.getDate() + daysPerBar) / 1000);
    bars.push({ from, to: next });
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
  const chart = chartIntervals(db, period, now).map(({ from, to }) => ({
    from, to, ...counts.get({ start: from, end: to }),
  }));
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
