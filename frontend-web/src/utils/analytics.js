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

// Number of tests on each calendar day of the last `days` days (days without tests count as 0).
export function dailyTestCounts(readings, days, now = new Date()) {
  const counts = new Map();
  for (const reading of readings) {
    const day = localDateKey(reading.taken_at);
    if (day) counts.set(day, (counts.get(day) || 0) + 1);
  }
  const result = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = localDateKey(date);
    result.push({ key, date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), tests: counts.get(key) || 0 });
  }
  return result;
}

// Share of readings per estimated-glucose status, in a fixed order for charts and legends.
export const STATUS_ORDER = [
  { key: 'Low', label: 'Low', match: ['Low', 'Danger - Low'], color: '#06b6d4' },
  { key: 'Normal', label: 'Normal', match: ['Normal'], color: '#10b981' },
  { key: 'Borderline', label: 'Borderline', match: ['Borderline'], color: '#f59e0b' },
  { key: 'High', label: 'High', match: ['High'], color: '#ef4444' },
  { key: 'Danger - High', label: 'Very high', match: ['Danger - High'], color: '#991b1b' },
  { key: 'Review required', label: 'Needs review', match: ['Review required'], color: '#8b5cf6' },
];

export function statusBreakdown(readings) {
  const rows = STATUS_ORDER.map((status) => ({ ...status, count: 0 }));
  let other = 0;
  for (const reading of readings) {
    const row = rows.find((r) => r.match.includes(reading.glucose_level));
    if (row) row.count += 1; else other += 1;
  }
  if (other) rows.push({ key: 'Unavailable', label: 'Unavailable', match: [], color: '#94a3b8', count: other });
  const total = readings.length;
  return rows.map((row) => ({ ...row, percent: total ? Math.round((row.count / total) * 100) : 0 }));
}
