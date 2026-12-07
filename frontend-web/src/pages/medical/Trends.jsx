import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getPatients, getAllReadings } from '../../utils/api';
import { GLUCOSE_STATUSES } from '../../utils/reportFilters';
import GlucoseLevelBadge from '../../components/GlucoseLevelBadge';
import TrendChart from '../../components/TrendChart';
import { estimatedGlucose, latestPatientReadings } from '../../utils/patientReadings';
import { filterByDays, toChartData } from '../../utils/monitoring';
import { dailyAcetoneTrend } from '../../utils/analytics';

export default function Trends() {
  const [patients, setPatients] = useState([]);
  const [readings, setReadings] = useState([]);
  const [searchParams] = useSearchParams();
  const [selectedPatient, setSelectedPatient] = useState(() => searchParams.get('patient') || 'all');
  const [range, setRange] = useState(30);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getPatients(), getAllReadings()])
      .then(([p, r]) => { setPatients(p.data); setReadings(r.data); })
      .catch(() => setError('Unable to load analytics. Please refresh to try again.'))
      .finally(() => setLoading(false));
  }, []);

  const filteredReadings = selectedPatient === 'all'
    ? readings
    : readings.filter((r) => r.patient_id === parseInt(selectedPatient));
  const ranged = filterByDays(filteredReadings, range);
  const chartData = selectedPatient === 'all' ? dailyAcetoneTrend(ranged) : toChartData(ranged, 60);

  const estimates = ranged.map(estimatedGlucose).filter(value => value !== null);
  const monitoredPatients = latestPatientReadings(ranged).size;
  const average = estimates.length ? (estimates.reduce((sum, value) => sum + value, 0) / estimates.length).toFixed(1) : '—';

  if (loading) return <div className="grid min-h-full place-items-center bg-[#eef3f8]"><div className="text-sm text-slate-600">Loading...</div></div>;

  return (
    <div className="min-h-full bg-[#eef3f8] px-4 py-7 text-slate-900 sm:px-6 xl:px-8 xl:py-6 xl:text-[13px]">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <div>
          <p className="mb-2 text-xs uppercase tracking-[0.16em] text-sky-700 sm:text-[13px]">Analytics workspace</p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[30px]">Clinic Trends</h1>
          <p className="mt-1 text-[13px] text-slate-500">Population and per-patient acetone monitoring trends</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}
        <label className="block max-w-md text-sm font-medium text-slate-600">Patient
          <select value={selectedPatient} onChange={(event) => setSelectedPatient(event.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3">
            <option value="all">All patients</option>
            {patients.map(patient => <option key={patient.id} value={String(patient.id)}>{patient.full_name} (#{patient.id})</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          {[7, 30, 90].map(days => <button key={days} aria-pressed={range === days} onClick={() => setRange(days)} className={range === days ? 'rounded-xl bg-sky-600 px-4 py-2 text-[13px] text-white' : 'rounded-xl border border-[#dbe4ef] bg-white px-4 py-2 text-[13px] text-slate-500'}>{days} days</button>)}
        </div>
        <section aria-label="Analytics summary" className="grid gap-3 sm:grid-cols-3">
          {[['Tests in selected period', ranged.length], ['Patients tested', monitoredPatients], ['Mean estimated glucose (mg/dL)', average]].map(([label, value]) => (
            <div key={label} className="rounded-[20px] border border-[#dbe4ef] bg-white p-4 shadow-sm">
              <p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-2xl font-bold">{error ? '—' : value}</p>
            </div>
          ))}
        </section>
        <section aria-label="Estimated glucose status counts" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {GLUCOSE_STATUSES.map(status => (
            <div key={status.value} className="rounded-[20px] border border-[#dbe4ef] bg-white p-4 shadow-sm">
              <p className="mb-3 text-[26px] font-bold">{ranged.filter(reading => reading.glucose_level === status.value || (status.value === 'Low' && reading.glucose_level === 'Danger - Low')).length}</p>
              <GlucoseLevelBadge level={status.value} />
            </div>
          ))}
          <p className="text-xs text-slate-500 sm:col-span-2 xl:col-span-5">Counts reflect estimated glucose readings, not diagnoses. {ranged.filter(reading => !GLUCOSE_STATUSES.some(status => status.value === reading.glucose_level) && reading.glucose_level !== 'Danger - Low').length} readings have an unavailable classification or require review.</p>
        </section>
        <section className="rounded-[24px] border border-[#dbe4ef] bg-white px-4 pb-5 pt-5 shadow-sm sm:px-6">
          <h2 className="mb-4 text-[18px] font-semibold leading-tight">{selectedPatient === 'all' ? 'Daily mean breath acetone (ppm)' : 'Patient breath acetone (ppm) · latest 60 tests'}</h2>
          <p className="mb-4 text-xs text-slate-500">{selectedPatient === 'all' ? 'Each point is the mean of recorded tests that day. Patients with more tests contribute more to the mean.' : 'Each point represents one recorded test for the selected patient.'}</p>
          <TrendChart data={chartData} height={280} light showReferenceBands={selectedPatient !== 'all'} />
        </section>
      </div>
    </div>
  );
}
