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
