import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { getPatients, getAllReadings } from '../../utils/api';
import GlucoseLevelBadge from '../../components/GlucoseLevelBadge';
import TrendChart from '../../components/TrendChart';
import { estimatedGlucose, latestPatientReadings, needsAttention, readingDate, sortPatients } from '../../utils/patientReadings';
import { filterByDays, toChartData } from '../../utils/monitoring';
import { dailyAcetoneTrend, dailyTestCounts, statusBreakdown } from '../../utils/analytics';

const panel = 'rounded-[20px] border border-[#dbe4ef] bg-white shadow-sm';
const ATTENTION_PREVIEW = 5;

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

  const allPatients = selectedPatient === 'all';
  const filteredReadings = allPatients
    ? readings
    : readings.filter((r) => r.patient_id === parseInt(selectedPatient));
  const ranged = filterByDays(filteredReadings, range);
  const chartData = allPatients ? dailyAcetoneTrend(ranged) : toChartData(ranged, 60);

  const estimates = ranged.map(estimatedGlucose).filter(value => value !== null);
  const acetone = ranged.map(r => r.acetone_ppm).filter(v => typeof v === 'number' && Number.isFinite(v));
  const mean = (values, digits) => values.length ? (values.reduce((sum, v) => sum + v, 0) / values.length).toFixed(digits) : '—';
  const summary = [
    ['Tests in period', ranged.length],
    ['Patients tested', latestPatientReadings(ranged).size],
    ['Mean estimated glucose (mg/dL)', mean(estimates, 1)],
    ['Mean breath acetone (ppm)', mean(acetone, 2)],
  ];

  const breakdown = statusBreakdown(ranged);
  const testsPerDay = dailyTestCounts(filteredReadings, range);
  const latest = latestPatientReadings(readings);
  const attention = sortPatients(patients.filter(p => needsAttention(latest.get(String(p.id)))), readings, 'attention');

  if (loading) return <div className="grid min-h-full place-items-center bg-[#eef3f8]"><div className="text-sm text-slate-600">Loading...</div></div>;

  return (
    <div className="min-h-full bg-[#eef3f8] px-4 py-7 text-slate-900 sm:px-6 xl:px-8 xl:py-6 xl:text-[13px]">
      <div className="mx-auto max-w-[1600px] space-y-5">
        <div>
          <p className="mb-2 text-xs uppercase tracking-[0.16em] text-sky-700 sm:text-[13px]">Analytics workspace</p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[30px]">Clinic Trends</h1>
          <p className="mt-1 text-[13px] text-slate-500">Population and per-patient breath acetone and estimated glucose trends</p>
        </div>
        {error && <p role="alert" className="rounded-xl bg-red-50 p-4 text-red-700">{error}</p>}

        <section aria-label="Analytics filters" className={`${panel} flex flex-wrap items-end gap-4 p-4`}>
          <label className="block min-w-[240px] flex-1 text-xs font-medium text-slate-600 sm:max-w-md">Patient
            <select value={selectedPatient} onChange={(event) => setSelectedPatient(event.target.value)} className="mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px]">
              <option value="all">All patients</option>
              {patients.map(patient => <option key={patient.id} value={String(patient.id)}>{patient.full_name}</option>)}
            </select>
          </label>
          <div>
            <p className="mb-1 text-xs font-medium text-slate-600">Period</p>
            <div className="flex gap-2">
              {[7, 30, 90].map(days => <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)} className={range === days ? 'min-h-10 rounded-xl bg-sky-600 px-4 text-[13px] font-medium text-white' : 'min-h-10 rounded-xl border border-[#dbe4ef] bg-white px-4 text-[13px] text-slate-600 hover:bg-slate-50'}>Last {days} days</button>)}
            </div>
          </div>
        </section>

        <section aria-label="Analytics summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {summary.map(([label, value]) => (
            <div key={label} className={`${panel} p-4`}>
              <p className="text-sm text-slate-600">{label}</p><p className="mt-2 text-2xl font-bold">{error ? '—' : value}</p>
            </div>
          ))}
        </section>

        <div className="grid gap-5 xl:grid-cols-2">
          <section aria-label="Glucose status breakdown" className={`${panel} p-5`}>
            <h2 className="text-[18px] font-semibold leading-tight">Glucose status breakdown</h2>
            <p className="mt-1 text-xs text-slate-500">Share of tests in the period by estimated glucose status. Estimates, not diagnoses.</p>
            {ranged.length ? <>
              <div className="mt-5 flex h-4 w-full overflow-hidden rounded-full bg-slate-100" role="img"
                aria-label={breakdown.filter(r => r.count).map(r => `${r.label} ${r.percent}%`).join(', ')}>
                {breakdown.filter(r => r.count).map(row => <div key={row.key} style={{ width: `${(row.count / ranged.length) * 100}%`, background: row.color }} title={`${row.label}: ${row.count}`} />)}
              </div>
              <ul className="mt-5 grid gap-2 sm:grid-cols-2">
                {breakdown.map(row => (
                  <li key={row.key} className={`flex items-center justify-between rounded-xl px-3 py-2 ${row.count ? 'bg-slate-50' : 'bg-white text-slate-400'}`}>
                    <span className="flex items-center gap-2"><span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: row.color }} />{row.label}</span>
                    <span className="font-semibold">{row.count} <span className="font-normal text-slate-500">({row.percent}%)</span></span>
                  </li>
                ))}
              </ul>
            </> : <p className="py-12 text-center text-sm text-slate-500">No tests in this period.</p>}
          </section>

          <section aria-label="Tests per day" className={`${panel} p-5`}>
            <h2 className="text-[18px] font-semibold leading-tight">Tests per day</h2>
            <p className="mt-1 text-xs text-slate-500">How often breath scans were taken in the last {range} days{allPatients ? '' : ' by this patient'}.</p>
            <div className="mt-4">
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={testsPerDay} margin={{ top: 6, right: 6, bottom: 0, left: -18 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 11 }} interval="preserveStartEnd" minTickGap={18} />
                  <YAxis allowDecimals={false} tick={{ fill: '#64748b', fontSize: 11 }} />
                  <Tooltip cursor={{ fill: '#f1f5f9' }} formatter={(value) => [value, 'Tests']} contentStyle={{ background: '#fff', border: '1px solid #dbe4ef', borderRadius: '12px', color: '#0f172a' }} />
                  <Bar dataKey="tests" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={22} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <section className={`${panel} px-4 pb-5 pt-5 sm:px-6`}>
          <h2 className="mb-1 text-[18px] font-semibold leading-tight">{allPatients ? 'Daily mean breath acetone (ppm)' : 'Patient breath acetone (ppm) · latest 60 tests'}</h2>
          <p className="mb-4 text-xs text-slate-500">{allPatients ? 'Each point is the mean of recorded tests that day. Patients with more tests contribute more to the mean.' : 'Each point represents one recorded test for the selected patient. Dashed lines mark 1.8 and 3.5 ppm.'}</p>
          <TrendChart data={chartData} height={280} light showReferenceBands={!allPatients} />
        </section>

        {allPatients && (
          <section aria-label="Patients needing attention" className={panel}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="flex items-center gap-2 text-[18px] font-semibold leading-tight">Patients needing attention
                  <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${attention.length ? 'bg-red-50 text-red-700' : 'bg-slate-100 text-slate-600'}`}>{attention.length}</span>
                </h2>
                <p className="mt-1 text-xs text-slate-500">Latest result is low, very low, high, very high or needs review. Most urgent first.</p>
              </div>
              {attention.length > ATTENTION_PREVIEW && <Link to="/medical/patients" className="text-sm font-medium text-sky-700 hover:underline">See all on Patients</Link>}
            </div>
            {attention.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">No patients need attention right now.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {attention.slice(0, ATTENTION_PREVIEW).map(patient => {
                  const reading = latest.get(String(patient.id));
                  const glucose = estimatedGlucose(reading);
                  return (
                    <li key={patient.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                      <div className="min-w-[180px]">
                        <p className="font-semibold">{patient.full_name}</p>
                        <p className="text-xs text-slate-500">Last tested {readingDate(reading)}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className="font-medium">{glucose !== null ? `${glucose} mg/dL` : '—'}</span>
                        <GlucoseLevelBadge level={reading?.glucose_level} />
                        <Link to={`/medical/readings?patient=${patient.id}`} className="whitespace-nowrap rounded-lg border border-sky-200 px-3 py-1.5 text-xs font-medium text-sky-700 hover:bg-sky-50">View readings</Link>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
