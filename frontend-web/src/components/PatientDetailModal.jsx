import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getLatestReading, resetPatientPassword } from '../utils/api';
import GlucoseLevelBadge from './GlucoseLevelBadge';
import { estimatedGlucose, readingDate } from '../utils/patientReadings';
import PatientCredentialsBanner from './PatientCredentialsBanner';

export default function PatientDetailModal({ patient, onClose, onPasswordReset }) {
  const [latest, setLatest] = useState(null);
  const [readingError, setReadingError] = useState('');
  const [loadedPatientId, setLoadedPatientId] = useState(null);
  const loadingReading = loadedPatientId !== patient?.id;
  const [resetMode, setResetMode] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState('');
  const [credentials, setCredentials] = useState(null);

  useEffect(() => {
    if (!patient?.id) return;
    let active = true;
    getLatestReading(patient.id)
      .then((r) => { if (active) { setLatest(r.data); setReadingError(''); } })
      .catch((err) => { if (active) {
        setLatest(null);
        setReadingError(err.response?.status === 404 ? '' : 'Latest reading could not be loaded. Close and reopen this profile to try again.');
      } })
      .finally(() => { if (active) setLoadedPatientId(patient.id); });
    return () => { active = false; };
  }, [patient?.id]);

  if (!patient) return null;

  const handleReset = async (e) => {
    e.preventDefault();
    setResetting(true);
    setResetError('');
    try {
      const body = newPassword.trim() ? { new_password: newPassword.trim() } : {};
      const res = await resetPatientPassword(patient.id, body);
      setCredentials({ email: res.data.email, password: res.data.temporary_password, message: res.data.message, emailSent: res.data.email_sent });
      setNewPassword('');
      setResetMode(false);
      onPasswordReset?.();
    } catch (err) {
      setResetError(err.response?.data?.detail || 'Failed to reset password.');
    } finally {
      setResetting(false);
    }
  };

  const created = patient.created_at
    ? new Date(patient.created_at).toLocaleDateString(undefined, { dateStyle: 'medium' })
    : '—';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <button type="button" className="absolute inset-0 bg-slate-900/45 backdrop-blur-sm" onClick={onClose} aria-label="Close" />
      <div role="dialog" aria-modal="true" aria-labelledby="patient-profile-title" className="relative w-full max-w-2xl max-h-[90dvh] overflow-auto rounded-[24px] border border-slate-200 bg-white text-slate-900 shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-cyan-400/40 bg-[#1c2637] px-5 py-5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-cyan-300/40 bg-[#0ba6de] text-xl font-bold text-white">
              {patient.full_name[0]}
            </div>
            <div>
              <h2 id="patient-profile-title" className="text-lg font-semibold tracking-tight text-white break-words">{patient.full_name}</h2>
              <p className="mt-1 text-xs text-sky-200">Patient profile · ID {patient.id}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close patient details" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-500 bg-slate-700 text-xl text-sky-100 transition-colors hover:bg-slate-600 hover:text-white">×</button>
        </div>

        <div className="p-5 space-y-5 sm:p-6">
          {credentials && (
            <div className="rounded-2xl bg-[#1c2637] p-1">
            <PatientCredentialsBanner
              email={credentials.email}
              password={credentials.password}
              title={credentials.emailSent ? 'New temporary password emailed to the patient' : 'New temporary password (email not sent)'}
              note={credentials.message}
              onDismiss={() => setCredentials(null)}
            />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 text-sm">
            {[
              { label: 'Age', value: `${patient.age} years`, tone: 'border-sky-200 bg-sky-50' },
              { label: 'Gender', value: patient.gender, tone: 'border-cyan-200 bg-cyan-50' },
              { label: 'Diabetes status', value: patient.is_diabetic || 'Unknown', tone: 'border-slate-200 bg-[#eef2f7]' },
              { label: 'Registered', value: created, tone: 'border-teal-200 bg-teal-50' },
            ].map((row) => (
              <div key={row.label} className={`rounded-2xl border px-4 py-3.5 ${row.tone}`}>
                <p className="text-slate-500 text-xs uppercase tracking-wider">{row.label}</p>
                <p className="text-slate-900 mt-1.5 font-semibold">{row.value}</p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl border border-sky-100 bg-[#f3f8fc] px-4 py-3.5 space-y-2">
            <p className="text-slate-500 text-xs uppercase tracking-wider">Contact & login</p>
            <p className="text-slate-900 text-sm break-all">
              <span className="text-slate-500">Email: </span>{patient.email}
            </p>
            {patient.contact && (
              <p className="text-slate-900 text-sm">
                <span className="text-slate-500">Phone: </span>{patient.contact}
              </p>
            )}
            <p className="text-slate-500 text-xs leading-relaxed">Password is hidden for security. Reset below if the patient forgot it.</p>
          </div>

          <div className="rounded-2xl border border-sky-200 bg-[#e2f2fc] p-5">
            <p className="text-slate-500 text-xs uppercase tracking-wider mb-2">Latest estimated glucose reading</p>
            {loadingReading ? (
              <p className="text-slate-500 text-sm">Loading...</p>
            ) : readingError ? <p role="alert" className="text-red-700 text-sm">{readingError}</p> : latest ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[#1c2637] text-2xl font-bold tracking-tight">{estimatedGlucose(latest) !== null ? `${estimatedGlucose(latest)} mg/dL` : 'Estimate unavailable'}</p>
                  <p className="text-slate-500 text-xs">Breath acetone: {latest.acetone_ppm ?? '—'} ppm</p>
                  <p className="text-slate-500 text-xs mt-1">
                    {readingDate(latest)} · {latest.temperature}°C · {latest.humidity}%
                  </p>
                </div>
                {estimatedGlucose(latest) !== null && <GlucoseLevelBadge level={latest.glucose_level} />}
              </div>
            ) : (
              <p className="text-slate-500 text-sm">No readings yet</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Link
              to={`/medical/readings?patient=${patient.id}`}
              onClick={onClose}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-sky-600 bg-sky-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sky-700"
            >
              View readings
            </Link>
            <Link
              to={`/medical/trends?patient=${patient.id}`}
              onClick={onClose}
              className="inline-flex min-h-10 items-center justify-center rounded-xl border border-sky-200 bg-white px-4 py-2 text-sm font-medium text-sky-700 transition-colors hover:bg-sky-50"
            >
              Trends
            </Link>
          </div>

          <div className="border-t border-slate-200 pt-4">
            {!resetMode ? (
              <button
                type="button"
                onClick={() => setResetMode(true)}
                className="rounded-lg px-1 py-1.5 text-sm font-medium text-sky-700 hover:text-sky-900"
              >
                Reset patient password
              </button>
            ) : (
              <form onSubmit={handleReset} className="space-y-3">
                <p className="text-slate-500 text-xs">Leave blank to auto-generate a temporary password.</p>
                <input
                  type="text"
                  placeholder="New password (optional, min 6 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-slate-900 text-sm placeholder-slate-400 focus:outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100"
                />
                {resetError && <p className="text-red-700 text-xs">{resetError}</p>}
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={resetting}
                    className="bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-xl"
                  >
                    {resetting ? 'Resetting...' : 'Confirm reset'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setResetMode(false); setNewPassword(''); setResetError(''); }}
                    className="text-slate-600 hover:text-slate-900 text-sm px-3"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
