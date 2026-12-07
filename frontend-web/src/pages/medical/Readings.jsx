import { useEffect, useState } from 'react';
import { getAllReadings, getPatients, deleteReading } from '../../utils/api';
import { useSearchParams } from 'react-router-dom';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

import GlucoseLevelBadge from '../../components/GlucoseLevelBadge';
import PatientDetailModal from '../../components/PatientDetailModal';
import { filterReports, GLUCOSE_STATUSES, glucoseLabel } from '../../utils/reportFilters';
import { readingDate } from '../../utils/patientReadings';
import TablePagination from '../../components/TablePagination';
import { paginationState } from '../../utils/pagination';

export default function Readings() {
  const [readings, setReadings] = useState([]);
  const [patients, setPatients] = useState([]);
  const [searchParams] = useSearchParams();
  const [selected, setSelected] = useState(() => searchParams.get('patient') || 'all');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [reviewOnly, setReviewOnly] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([getAllReadings(), getPatients()])
      .then(([r, p]) => { setReadings(r.data); setPatients(p.data); })
      .catch(() => setError('Unable to load reports. Please refresh to try again.'))
      .finally(() => setLoading(false));
  }, []);

  const filtered = filterReports(readings, patients, { patient: selected, search, status, from, to, reviewOnly });
  const pagination = paginationState(filtered.length, page, pageSize);
  const visibleReadings = filtered.slice(pagination.offset, pagination.end);
  const updateFilter = (setter) => (event) => { setter(event.target.value); setPage(1); };
  const clearFilters = () => { setSelected('all'); setSearch(''); setStatus(''); setReviewOnly(false); setFrom(''); setTo(''); setPage(1); };
  const inputClass = 'mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-500';

  const chartData = [...filtered].sort((a, b) => new Date(a.taken_at) - new Date(b.taken_at)).slice(-20).map(r => ({
    time: new Date(r.taken_at).toLocaleDateString(),
    ppm: r.acetone_ppm,
    status: glucoseLabel(r.glucose_level),
  }));

  const remove = async (id) => {
    if (!confirm('Delete this reading?')) return;
    try {
      await deleteReading(id);
      const r = await getAllReadings();
      setReadings(r.data);
    } catch { setError('Unable to delete or refresh this report. Please try again.'); }
  };

  const patientName = (id) => patients.find(p => p.id === id)?.full_name || `Patient #${id}`;

  if (loading) return <div className="grid min-h-full place-items-center bg-[#eef3f8]"><div className="text-sm text-slate-600">Loading...</div></div>;

  return (
    <div className="min-h-full bg-[#eef3f8] px-4 py-7 text-slate-900 sm:px-6 xl:px-8 xl:py-6 xl:text-[13px]">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6">
          <p className="mb-2 text-xs uppercase tracking-[0.16em] text-sky-700 sm:text-[13px]">Monitoring records</p>
          <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[30px]">Readings History</h1>
          <p className="mt-1 text-[13px] text-slate-600">{filtered.length} matching readings</p>
        </div>

        <section aria-label="Report filters" className="mb-6 rounded-[20px] border border-[#dbe4ef] bg-white p-4 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <label className="text-xs font-medium text-slate-600">Search patients
              <input type="search" value={search} onChange={updateFilter(setSearch)} placeholder="Search by patient name or Patient ID..." className={inputClass} />
            </label>
            <label className="text-xs font-medium text-slate-600">Patient
              <select value={selected} onChange={updateFilter(setSelected)} className={inputClass}>
                <option value="all">All Patients</option>
                {patients.map(p => <option key={p.id} value={String(p.id)}>{p.full_name} (#{p.id})</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Reading status
              <select value={status} onChange={updateFilter(setStatus)} className={inputClass}>
                <option value="">All Statuses</option>
                <option value="Review required">Review required</option>
                {GLUCOSE_STATUSES.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="text-xs font-medium text-slate-600">Test date from
              <input type="date" value={from} max={to || undefined} onChange={updateFilter(setFrom)} className={inputClass} />
            </label>
            <label className="text-xs font-medium text-slate-600">Test date to
              <input type="date" value={to} min={from || undefined} onChange={updateFilter(setTo)} className={inputClass} />
            </label>
          </div>
          <label className="mt-3 flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={reviewOnly} onChange={(event) => { setReviewOnly(event.target.checked); setPage(1); }} />
            Readings needing review (low, high, very high, or flagged by the system)
          </label>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p role="status" className="text-slate-500">{filtered.length} of {readings.length} records</p>
            <button type="button" onClick={clearFilters} className="rounded-lg px-3 py-2 font-medium text-sky-700 hover:bg-sky-50">Clear Filters</button>
          </div>
          {from && to && from > to && <p role="alert" className="text-xs text-red-700">Choose an end date on or after the start date.</p>}
        </section>
        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        {chartData.length > 1 && new Set(filtered.map(reading => String(reading.patient_id))).size === 1 && (
          <div className="mb-6 rounded-[24px] border border-[#dbe4ef] bg-white px-4 pb-5 pt-5 shadow-sm sm:px-6">
            <h3 className="mb-4 text-[18px] font-semibold leading-tight">Breath Acetone Trend · latest 20 matching tests</h3>
            <ResponsiveContainer width="100%" height={210}>
              <LineChart data={chartData} margin={{ top: 10, right: 6, bottom: 5, left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#dbe4ef" />
                <XAxis dataKey="time" tick={{ fill: '#64748b', fontSize: 12 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 12 }} />
                <Tooltip labelFormatter={(label, payload) => `${label} · ${payload?.[0]?.payload?.status || 'Unavailable'}`} contentStyle={{ background: '#fff', border: '1px solid #dbe4ef', borderRadius: '12px', color: '#0f172a' }} />
                <Line name="Breath Acetone (ppm)" type="monotone" dataKey="ppm" stroke="#3b82f6" strokeWidth={2} dot={{ fill: '#3b82f6', r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="overflow-hidden rounded-[24px] border border-[#dbe4ef] bg-white shadow-sm">
          {filtered.length === 0 ? (
            <div className="py-20 text-center text-sm text-slate-500">No records found</div>
          ) : (
            <div className="overflow-x-auto [scrollbar-color:#94a3b8_transparent]" tabIndex={0} role="region" aria-label="Readings history table">
              <table className="w-full min-w-[1000px] whitespace-nowrap text-left">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#f5f7fa]">
                    {['Patient ID', 'Patient Name', 'Estimated Glucose (mg/dL)', 'Reading Status', 'Breath Acetone (ppm)', 'Test Date & Time', 'Actions'].map(h => (
                      <th key={h} scope="col" className="px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visibleReadings.map((r) => (
                    <tr key={r.id} className="h-12 border-b border-slate-200 text-[13px] transition-colors last:border-b-0 hover:bg-slate-50">
                      <td className="px-4 text-slate-500">{r.patient_id}</td>
                      <td className="px-4 text-slate-700">{patientName(r.patient_id)}</td>
                      <td className="px-4 font-medium">
                        {(r.estimated_glucose_mg_dl ?? r.predicted_bgl) != null
                          ? `${r.estimated_glucose_mg_dl ?? r.predicted_bgl} mg/dL`
                          : '—'}
                      </td>
                      <td className="px-4">
                        <GlucoseLevelBadge level={r.glucose_level} />
                      </td>
                      <td className="px-4 font-mono">{r.acetone_ppm ?? '—'}</td>
                      <td className="px-4 text-xs text-slate-500">{readingDate(r)}</td>
                      <td className="px-4">
                        <button type="button" aria-label={`View details for ${patientName(r.patient_id)}`} disabled={!patients.some(p => p.id === r.patient_id)} onClick={() => setDetail(patients.find(p => p.id === r.patient_id))} className="mr-2 rounded-lg px-2 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 disabled:opacity-40">View Details</button>
                        <button type="button" aria-label="Delete reading" title="Delete reading" onClick={() => remove(r.id)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700">
                          <svg aria-hidden="true" className="h-[18px] w-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination label="Report pagination" total={filtered.length} page={pagination.page} pageSize={pageSize}
            onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </div>
      </div>
      {detail && <PatientDetailModal patient={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}
