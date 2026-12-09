import test from 'node:test';
import assert from 'node:assert/strict';
import { dailyAcetoneTrend } from './analytics.js';

test('population trend averages tests per calendar day instead of connecting different patients', () => {
  const result = dailyAcetoneTrend([
    { patient_id: 1, acetone_ppm: 1, taken_at: '2026-11-02T08:00:00' },
    { patient_id: 2, acetone_ppm: 3, taken_at: '2026-11-02T09:00:00' },
    { patient_id: 2, acetone_ppm: 4, taken_at: '2026-11-01T09:00:00' },
    { acetone_ppm: null, taken_at: '2026-11-02T10:00:00' },
    { acetone_ppm: 4, taken_at: 'invalid' },
  ]);
  assert.deepEqual(result, [
    { date: '2026-11-01', ppm: 4, tests: 1 },
    { date: '2026-11-02', ppm: 2, tests: 2 },
  ]);
});

test('tests per day include empty days and status breakdown counts every reading once', async () => {
  const { dailyTestCounts, statusBreakdown } = await import('./analytics.js');
  const now = new Date(2026, 10, 3, 12);
  const counts = dailyTestCounts([
    { taken_at: new Date(2026, 10, 3, 8).toISOString() }, { taken_at: new Date(2026, 10, 3, 9).toISOString() },
    { taken_at: new Date(2026, 10, 1, 9).toISOString() }, { taken_at: 'invalid' },
  ], 3, now);
  assert.deepEqual(counts.map((d) => d.tests), [1, 0, 2]);
  const breakdown = statusBreakdown([
    { glucose_level: 'Normal' }, { glucose_level: 'Normal' }, { glucose_level: 'Danger - Low' },
    { glucose_level: 'Danger - High' }, { glucose_level: null },
  ]);
  const by = Object.fromEntries(breakdown.map((r) => [r.key, r.count]));
  assert.equal(by.Normal, 2); assert.equal(by.Low, 1); assert.equal(by['Danger - High'], 1); assert.equal(by.Unavailable, 1);
  assert.equal(breakdown.reduce((sum, r) => sum + r.count, 0), 5);
});
