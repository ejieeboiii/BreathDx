import { localDateKey } from './reportFilters.js';

export function dailyAcetoneTrend(readings) {
  const days = new Map();
  for (const reading of readings) {
    const day = localDateKey(reading.taken_at);
    if (!day || typeof reading.acetone_ppm !== 'number' || !Number.isFinite(reading.acetone_ppm)) continue;
    const entry = days.get(day) || { sum: 0, count: 0 };
    entry.sum += reading.acetone_ppm;
    entry.count += 1;
    days.set(day, entry);
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, { sum, count }]) => ({
    date, ppm: Number((sum / count).toFixed(2)), tests: count,
  }));
}
