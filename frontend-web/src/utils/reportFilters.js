// Presentation only: classifications come from the existing API, never from new thresholds.
export const GLUCOSE_STATUSES = [
  { value: 'Low', label: 'Low Estimated Reading' },
  { value: 'Normal', label: 'Normal-Range Estimate' },
  { value: 'Borderline', label: 'Borderline Estimated Reading' },
  { value: 'High', label: 'High Estimated Reading' },
  { value: 'Danger - High', label: 'Very High Estimated Reading' },
];

export function glucoseLabel(level) {
  return GLUCOSE_STATUSES.find((status) => status.value === level)?.label
    || (level === 'Danger - Low' ? 'Low Estimated Reading' : level || 'Unavailable');
}

// Follow-up flags reuse API classifications; they do not establish new clinical thresholds.
export function needsReadingReview(reading) {
  return ['Low', 'Danger - Low', 'High', 'Danger - High', 'Review required'].includes(reading?.glucose_level);
}

export function localDateKey(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function filterReports(readings, patients, { patient = 'all', search = '', status = '', from = '', to = '', reviewOnly = false }) {
  const names = new Map(patients.map((person) => [String(person.id), person.full_name || '']));
  const query = search.trim().toLowerCase();
  return readings.filter((reading) => {
    const id = String(reading.patient_id);
    const date = localDateKey(reading.taken_at);
    return (patient === 'all' || id === patient)
      && (!query || id.toLowerCase().includes(query) || names.get(id)?.toLowerCase().includes(query))
      && (!status || reading.glucose_level === status || (status === 'Low' && reading.glucose_level === 'Danger - Low'))
      && (!reviewOnly || needsReadingReview(reading))
      && (!from || (date && date >= from))
      && (!to || (date && date <= to));
  });
}
