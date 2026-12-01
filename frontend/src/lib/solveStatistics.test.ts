import { expect, it } from 'vitest';
import type { Solve } from './api';
import { solveStatistics } from './solveStatistics';

function attempt(day: number, time_ms: number, penalty: Solve['penalty'] = 'none'): Solve {
  return { id: String(day), scramble: 'R', event: '333', time_ms, penalty,
    created_at: new Date(2026, 10, day, 12).toISOString() };
}

it('includes penalties, excludes DNFs from completed times and trims rolling averages', () => {
  const stats = solveStatistics([
    attempt(2, 10000), attempt(3, 10000, '+2'), attempt(4, 14000),
    attempt(5, 20000), attempt(6, 12000, 'DNF'), attempt(20, 15000, 'DNF'),
  ]);
  expect(stats.median).toBe(13000);
  expect(stats.ao5).toEqual([null, null, null, null, (12000 + 14000 + 20000) / 3, Infinity]);
  expect(stats.bestAo5).toBe((12000 + 14000 + 20000) / 3);
  expect(stats.bestAo12).toBeNull();
  expect(stats.bins.reduce((count, row) => count + row.count, 0)).toBe(4);
  expect(stats.weeks.map(week => week.count)).toEqual([5, 0, 1]);
});

it('preserves activity when every attempt is a DNF', () => {
  const stats = solveStatistics([attempt(2, 10000, 'DNF')]);
  expect(stats.median).toBeNull();
  expect(stats.max).toBeNull();
  expect(stats.bins).toEqual([]);
  expect(stats.weeks[0].count).toBe(1);
});
