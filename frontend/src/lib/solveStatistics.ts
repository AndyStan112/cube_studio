import { averageOf, effective, formatTime, type Solve } from './api';

export function solveStatistics(solves: Solve[]) {
  const times = solves.map(effective);
  const sorted = times.filter(Number.isFinite).sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = !sorted.length ? null : sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  const max = sorted.at(-1) ?? null;
  const ao5 = rolling(5);
  const ao12 = rolling(12);
  const bins: { label: string; count: number }[] = [];
  if (sorted.length && max !== null) {
    const width = Math.max(1000, Math.ceil((max - sorted[0]) / 5000) * 1000);
    const start = Math.floor(sorted[0] / width) * width;
    for (let lower = start; lower <= max; lower += width) {
      const upper = lower + width;
      bins.push({label: `${formatTime(lower)}–${formatTime(upper)}`, count: sorted.filter(ms => ms >= lower && ms < upper).length});
    }
  }

  const weeks = new Map<number, number>();
  const lastWeek = weekStart(solves.at(-1)?.created_at);
  if (lastWeek !== null) {
    const firstWeek = Math.max(weekStart(solves[0].created_at) ?? lastWeek, lastWeek - 7 * 604800000);
    for (let week = firstWeek; week <= lastWeek; week += 604800000) weeks.set(week, 0);
    for (const solve of solves) {
      const week = weekStart(solve.created_at);
      if (week !== null && weeks.has(week)) weeks.set(week, weeks.get(week)! + 1);
    }
  }
  const date = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return { times, median, max, ao5, bestAo5: best(ao5), bestAo12: best(ao12), bins,
    weeks: [...weeks].map(([week, count]) => ({label: date.format(week), count})) };

  function rolling(size: number) {
    return solves.map((_, i) => i + 1 < size ? null : averageOf(solves.slice(i + 1 - size, i + 1), size));
  }
}

function best(values: (number | null)[]) {
  return values.reduce<number | null>((min, value) => value === null ? min : min === null ? value : Math.min(min, value), null);
}

function weekStart(value: string | undefined) {
  if (!value) return null;
  const local = new Date(value);
  if (Number.isNaN(local.valueOf())) return null;
  const day = new Date(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()));
  return day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7);
}

export type SolveStatistics = ReturnType<typeof solveStatistics>;
