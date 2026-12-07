import test from 'node:test';
import assert from 'node:assert/strict';
import { filterReports, GLUCOSE_STATUSES, glucoseLabel } from './reportFilters.js';

// Isolated fixtures only; no patient records are written or sent to the application.
const patients = [{ id: 12, full_name: 'Example Alpha' }, { id: 23, full_name: 'Example Beta' }];
const readings = [
  { id: 1, patient_id: 12, glucose_level: 'High', taken_at: '2026-11-10T00:00:00' },
  { id: 2, patient_id: 12, glucose_level: 'Normal', taken_at: '2026-11-11T23:59:59' },
  { id: 3, patient_id: 23, glucose_level: 'Danger - High', taken_at: '2026-11-12T12:00:00' },
  { id: 4, patient_id: 23, glucose_level: 'Review required', taken_at: null },
];

test('default includes all records, including unclassified records', () => {
  assert.deepEqual(filterReports(readings, patients, {}), readings);
});

test('review filter includes low and high API flags and intersects other filters', () => {
  const flagged = [...readings, { id: 5, patient_id: 12, glucose_level: 'Danger - Low' }];
  assert.deepEqual(filterReports(flagged, patients, { reviewOnly: true }).map(r => r.id), [1, 3, 4, 5]);
  assert.deepEqual(filterReports(flagged, patients, { reviewOnly: true, patient: '23', from: '2026-11-12' }).map(r => r.id), [3]);
});
test('partial names and IDs match without case or surrounding whitespace', () => {
  assert.equal(filterReports(readings, patients, { search: ' ALP ' }).length, 2);
  assert.equal(filterReports(readings, patients, { search: '2' }).length, 4);
  assert.equal(filterReports(readings, patients, { search: 'missing' }).length, 0);
});
test('patient, search, status and inclusive local dates intersect', () => {
  assert.deepEqual(filterReports(readings, patients, {
    patient: '12', search: 'Alpha', status: 'Normal', from: '2026-11-11', to: '2026-11-11',
  }).map(r => r.id), [2]);
  assert.equal(filterReports(readings, patients, { status: 'High', search: 'Beta' }).length, 0);
  assert.equal(filterReports(readings, patients, { from: '2026-11-12', to: '2026-11-10' }).length, 0);
});
test('API classifications determine status without reclassifying numeric estimates', () => {
  assert.equal(filterReports([{ patient_id: 12, predicted_bgl: 400, glucose_level: 'Review required' }], patients, { status: 'Danger - High' }).length, 0);
  assert.deepEqual(filterReports(readings, patients, { status: 'Danger - High' }).map(r => r.id), [3]);
});
test('canonical labels and unavailable states remain consistent', () => {
  assert.deepEqual(GLUCOSE_STATUSES.map(s => glucoseLabel(s.value)), [
    'Low Estimated Reading', 'Normal-Range Estimate', 'Borderline Estimated Reading',
    'High Estimated Reading', 'Very High Estimated Reading',
  ]);
  assert.equal(glucoseLabel(null), 'Unavailable');
  assert.equal(glucoseLabel('Review required'), 'Review required');
});
