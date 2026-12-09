export function estimatedGlucose(reading) {
  const value = reading?.estimated_glucose_mg_dl ?? reading?.predicted_bgl;
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

// Select the latest test, never an older estimate paired with a newer test date.
export function latestPatientReadings(readings) {
  const latest = new Map();
  for (const reading of readings) {
    const key = String(reading.patient_id);
    const previous = latest.get(key);
    const time = reading.taken_at ? new Date(reading.taken_at).getTime() : NaN;
    const previousTime = previous?.taken_at ? new Date(previous.taken_at).getTime() : NaN;
    if (!previous || (Number.isFinite(time) && (!Number.isFinite(previousTime) || time > previousTime))
      || (time === previousTime && Number(reading.id) > Number(previous.id))) {
      latest.set(key, reading);
    }
  }
  return latest;
}

export function readingDate(reading) {
  const date = reading?.taken_at ? new Date(reading.taken_at) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleString() : '—';
}

export function patientReadingStatus(reading) {
  if (!reading) return 'No readings yet';
  if (estimatedGlucose(reading) === null) return 'Unavailable';
  return reading.glucose_level || 'Unavailable';
}

// Patients whose latest reading needs attention (low, very low, high, very high or needs review).
export const ATTENTION = 'attention';

// Lower number = more urgent; used to list patients who may need care first.
const URGENCY = {
  'Danger - High': 0, 'Danger - Low': 1, High: 2, Low: 3, 'Review required': 4,
  Borderline: 5, Unavailable: 6, Normal: 7, 'No readings yet': 8,
};

export function needsAttention(reading) {
  return ['Low', 'Danger - Low', 'High', 'Danger - High', 'Review required'].includes(reading?.glucose_level);
}

// Count of patients per latest status, plus the "needs attention" group.
export function statusCounts(patients, readings) {
  const latest = latestPatientReadings(readings);
  const counts = { all: patients.length, [ATTENTION]: 0 };
  for (const patient of patients) {
    const reading = latest.get(String(patient.id));
    let status = patientReadingStatus(reading);
    if (status === 'Danger - Low') status = 'Low';
    counts[status] = (counts[status] || 0) + 1;
    if (needsAttention(reading)) counts[ATTENTION] += 1;
  }
  return counts;
}

export function sortPatients(patients, readings, mode = 'attention') {
  const latest = latestPatientReadings(readings);
  const time = (p) => { const t = new Date(latest.get(String(p.id))?.taken_at || 0).getTime(); return Number.isFinite(t) ? t : 0; };
  const byName = (a, b) => (a.full_name || '').localeCompare(b.full_name || '');
  const list = [...patients];
  if (mode === 'name') return list.sort(byName);
  if (mode === 'recent') return list.sort((a, b) => time(b) - time(a) || byName(a, b));
  const rank = (p) => URGENCY[patientReadingStatus(latest.get(String(p.id)))] ?? 6;
  return list.sort((a, b) => rank(a) - rank(b) || time(b) - time(a) || byName(a, b));
}

export function filterPatients(patients, readings, { search = '', status = '', from = '', to = '' } = {}) {
  const latest = latestPatientReadings(readings);
  const terms = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return patients.filter((patient) => {
    const reading = latest.get(String(patient.id));
    const currentStatus = patientReadingStatus(reading);
    const date = reading?.taken_at ? new Date(reading.taken_at) : null;
    const dateKey = date && Number.isFinite(date.getTime())
      ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
    const name = (patient.full_name || '').toLowerCase();
    const email = (patient.email || '').toLowerCase();
    return terms.every(term => name.includes(term) || email.includes(term)
        || (term.replace(/^#/, '') && String(patient.id).includes(term.replace(/^#/, ''))))
      && (!status || (status === ATTENTION ? needsAttention(reading)
        : currentStatus === status || (status === 'Low' && currentStatus === 'Danger - Low')))
      && (!from || (dateKey && dateKey >= from))
      && (!to || (dateKey && dateKey <= to));
  });
}
