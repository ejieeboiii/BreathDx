import test from 'node:test';
import assert from 'node:assert/strict';
import { paginationState, pageNumbers } from './pagination.js';
import { filterReports } from './reportFilters.js';

test('first and last pages retain correct ranges for all supported page sizes', () => {
  for (const size of [10, 25, 50]) {
    const first = paginationState(286, 1, size);
    assert.equal(first.start, 1);
    assert.equal(first.end, size);
    assert.equal(first.offset, 0);
    const last = paginationState(286, first.pages, size);
    assert.equal(last.end, 286);
    assert.equal(last.end - last.offset, 286 % size);
  }
});

test('deleting the last record on a page clamps to the preceding valid page', () => {
  assert.equal(paginationState(21, 3, 10).page, 3);
  assert.deepEqual(paginationState(20, 3, 10), { page: 2, pages: 2, offset: 10, start: 11, end: 20 });
  assert.deepEqual(paginationState(0, 5, 10), { page: 1, pages: 1, offset: 0, start: 0, end: 0 });
  assert.equal(paginationState(10, -1, 10).page, 1);
});

test('exact page boundaries do not produce an extra empty page', () => {
  assert.equal(paginationState(50, 2, 25).pages, 2);
  assert.equal(paginationState(50, 2, 25).end, 50);
  assert.equal(paginationState(1, 1, 50).end, 1);
});

test('page numbers remain bounded and include first, current and last pages', () => {
  assert.deepEqual(pageNumbers(1, 1), [1]);
  assert.deepEqual(pageNumbers(3, 5), [1, 2, 3, 4, 5]);
  for (let page = 1; page <= 29; page++) {
    const numbers = pageNumbers(page, 29);
    assert.ok(numbers.length <= 7);
    assert.ok(numbers.includes(page));
    assert.equal(numbers[0], 1);
    assert.equal(numbers.at(-1), 29);
    assert.equal(new Set(numbers).size, numbers.length);
  }
});

test('search and status filters are applied before pagination and counts', () => {
  // Isolated fixtures, never stored or sent to the application.
  const readings = Array.from({ length: 60 }, (_, id) => ({ id, patient_id: id % 2, glucose_level: 'High' }));
  const filtered = filterReports(readings, [{ id: 0, full_name: 'Test Alpha' }, { id: 1, full_name: 'Test Beta' }], { search: 'alpha', status: 'High' });
  const state = paginationState(filtered.length, 2, 25);
  const visible = filtered.slice(state.offset, state.end);
  assert.equal(filtered.length, 30);
  assert.equal(visible.length, 5);
  assert.ok(visible.every(reading => reading.patient_id === 0));
  assert.equal(state.start, 26);
  assert.equal(state.end, 30);
});
