import test from 'node:test';
import assert from 'node:assert/strict';
import { estimatedGlucose, latestPatientReadings, readingDate, filterPatients, patientReadingStatus, sortPatients, statusCounts, ATTENTION } from './patientReadings.js';

test('patient search supports reordered names, extra whitespace and prefixed IDs', () => {
  const patients = [{ id: 12, full_name: 'Juan Dela Cruz' }, { id: 23, full_name: 'Ana Santos' }];
  for (const search of [' CRUZ   juan ', '#12', 'Juan 12']) {
    assert.deepEqual(filterPatients(patients, [], { search }).map(p => p.id), [12]);
  }
});

test('no tests and a test missing its estimate are distinct filterable states', () => {
  const patients = [{ id: 1 }, { id: 2 }, { id: 3 }];
  const readings = [
    { id: 1, patient_id: 2, taken_at: '2026-11-01', predicted_bgl: 100, glucose_level: 'Normal' },
    { id: 2, patient_id: 2, taken_at: '2026-11-02', predicted_bgl: null },
    { id: 3, patient_id: 3, taken_at: '2026-11-02', predicted_bgl: 65, glucose_level: 'Low' },
  ];
  assert.equal(patientReadingStatus(undefined), 'No readings yet');
  assert.deepEqual(filterPatients(patients, readings, { status: 'No readings yet' }).map(p => p.id), [1]);
  assert.deepEqual(filterPatients(patients, readings, { status: 'Unavailable' }).map(p => p.id), [2]);
  assert.deepEqual(filterPatients(patients, readings, { status: 'Normal' }), []);
  assert.deepEqual(filterPatients(patients, readings, { status: 'Low', from: '2026-11-02', to: '2026-11-02' }).map(p => p.id), [3]);
});

test('latest reading is selected by test date regardless of response order or patient ID type', () => {
  const older = { id: 1, patient_id: 12, taken_at: '2026-11-01T00:00:00Z', predicted_bgl: 100, glucose_level: 'Normal' };
  const newer = { id: 2, patient_id: '12', taken_at: '2026-11-02T00:00:00Z', predicted_bgl: 200, glucose_level: 'High' };
  assert.equal(latestPatientReadings([newer, older]).get('12'), newer);
  assert.equal(latestPatientReadings([older, newer]).get('12'), newer);
  assert.equal(latestPatientReadings([older, newer]).has('99'), false);
});

test('a newer test without an estimate never inherits an older value or status', () => {
  const result = latestPatientReadings([
    { id: 1, patient_id: 12, taken_at: '2026-11-01', predicted_bgl: 200, glucose_level: 'High' },
    { id: 2, patient_id: 12, taken_at: '2026-11-02', predicted_bgl: null },
  ]).get('12');
  assert.equal(result.id, 2);
  assert.equal(estimatedGlucose(result), null);
});

test('estimate supports both existing API fields and zero, rejecting absent and invalid values', () => {
  assert.equal(estimatedGlucose({ estimated_glucose_mg_dl: 120, predicted_bgl: 100 }), 120);
  assert.equal(estimatedGlucose({ predicted_bgl: 0 }), 0);
  for (const reading of [undefined, {}, { predicted_bgl: null }, { predicted_bgl: NaN }, { predicted_bgl: Infinity }]) {
    assert.equal(estimatedGlucose(reading), null);
  }
});

test('date ties use the newer record ID and invalid dates do not replace valid latest tests', () => {
  const valid = { id: 2, patient_id: 12, taken_at: '2026-11-02' };
  assert.equal(latestPatientReadings([
    valid, { id: 1, patient_id: 12, taken_at: '2026-11-02' },
    { id: 3, patient_id: 12, taken_at: 'invalid' },
  ]).get('12'), valid);
  assert.equal(readingDate({ taken_at: 'invalid' }), '—');
  assert.equal(readingDate(null), '—');
  assert.equal(readingDate(valid), new Date(valid.taken_at).toLocaleString());
});

test('search matches email, and the needs-attention filter, counts and sort agree', () => {
  const patients = [
    { id: 1, full_name: 'Ana Santos', email: 'ana@example.com' },
    { id: 2, full_name: 'Ben Cruz', email: 'ben@example.com' },
    { id: 3, full_name: 'Carla Reyes', email: 'carla@example.com' },
    { id: 4, full_name: 'Dino Lim', email: 'dino@example.com' },
  ];
  const readings = [
    { id: 1, patient_id: 1, taken_at: '2026-11-03', predicted_bgl: 100, glucose_level: 'Normal' },
    { id: 2, patient_id: 2, taken_at: '2026-11-02', predicted_bgl: 320, glucose_level: 'Danger - High' },
    { id: 3, patient_id: 3, taken_at: '2026-11-04', predicted_bgl: 190, glucose_level: 'High' },
  ];
  assert.deepEqual(filterPatients(patients, readings, { search: 'BEN@EXAMPLE' }).map(p => p.id), [2]);
  assert.deepEqual(filterPatients(patients, readings, { status: ATTENTION }).map(p => p.id), [2, 3]);
  const counts = statusCounts(patients, readings);
  assert.equal(counts.all, 4); assert.equal(counts[ATTENTION], 2); assert.equal(counts['No readings yet'], 1);
  assert.deepEqual(sortPatients(patients, readings, 'attention').map(p => p.id), [2, 3, 1, 4]);
  assert.deepEqual(sortPatients(patients, readings, 'name').map(p => p.id), [1, 2, 3, 4]);
  assert.deepEqual(sortPatients(patients, readings, 'recent').map(p => p.id), [3, 1, 2, 4]);
});
