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
    return terms.every(term => name.includes(term) || (term.replace(/^#/, '') && String(patient.id).includes(term.replace(/^#/, ''))))
      && (!status || currentStatus === status || (status === 'Low' && currentStatus === 'Danger - Low'))
      && (!from || (dateKey && dateKey >= from))
      && (!to || (dateKey && dateKey <= to));
  });
}
