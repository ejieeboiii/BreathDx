import { useEffect, useState } from 'react';
import { getActivityLogs, getActivityLogFilters } from '../../utils/api';
import TablePagination from '../../components/TablePagination';

// Older log entries mention internal record numbers, e.g. "Jeng Medina (#3, …)" or "reading #12".
// Hide them on screen; the stored audit records stay unchanged.
const hideIds = (text) => (text || '')
  .replace(/ \(#\d+\)/g, '')
  .replace(/\(#\d+, /g, '(')
  .replace(/\b(reading) #\d+/gi, '$1');

const ROLE_LABELS = { medical: 'Healthcare provider', patient: 'Patient', device: 'Sensor device', system: 'System' };
const ROLE_STYLES = {
  medical: 'bg-sky-50 text-sky-800 ring-sky-200',
  patient: 'bg-violet-50 text-violet-800 ring-violet-200',
  device: 'bg-amber-50 text-amber-800 ring-amber-200',
  system: 'bg-slate-100 text-slate-700 ring-slate-200',
};
const EMPTY_FILTERS = { q: '', role: '', module: '', action: '', status: '', date_from: '', date_to: '' };

const formatDate = (value) => new Date(value).toLocaleString(undefined, {
  year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

export default function ActivityLogs() {
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [search, setSearch] = useState('');
  const [options, setOptions] = useState({ roles: [], modules: [], actions: [], statuses: [] });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [data, setData] = useState({ total: 0, items: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    getActivityLogFilters().then((res) => setOptions(res.data)).catch(() => {});
  }, [refreshKey]);

  // Wait for typing to pause before searching.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) => (current.q === search ? current : { ...current, q: search }));
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const invalidRange = filters.date_from && filters.date_to && filters.date_from > filters.date_to;

  useEffect(() => {
    if (invalidRange) return;
    let active = true;
    setLoading(true);
    const params = Object.fromEntries(Object.entries(filters).filter(([, value]) => value));
    getActivityLogs({ ...params, limit: pageSize, offset: (page - 1) * pageSize })
      .then((res) => { if (active) { setData(res.data); setError(''); } })
      .catch((err) => { if (active) setError(err?.response?.data?.detail || 'Unable to load activity logs. Please try again.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, page, pageSize, refreshKey, invalidRange]);

  const updateFilter = (key) => (event) => { setFilters((current) => ({ ...current, [key]: event.target.value })); setPage(1); };
  const clearFilters = () => { setFilters(EMPTY_FILTERS); setSearch(''); setPage(1); };
  const inputClass = 'mt-1 min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-[13px] focus:outline-none focus:ring-2 focus:ring-sky-500';
  const select = (key, label, values, format = (value) => value) => (
    <label className="text-xs font-medium text-slate-600">{label}
      <select value={filters[key]} onChange={updateFilter(key)} className={inputClass}>
        <option value="">All</option>
        {values.map((value) => <option key={value} value={value}>{format(value)}</option>)}
      </select>
    </label>
  );

  return (
    <div className="min-h-full bg-[#eef3f8] px-4 py-7 text-slate-900 sm:px-6 xl:px-8 xl:py-6 xl:text-[13px]">
      <div className="mx-auto max-w-[1600px]">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="mb-2 text-xs uppercase tracking-[0.16em] text-sky-700 sm:text-[13px]">Audit trail</p>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[30px]">Activity Logs</h1>
            <p className="mt-1 text-[13px] text-slate-600">
              Read-only record of sign-ins, patient records, scans and readings for you and your patients.
            </p>
          </div>
          <button type="button" onClick={() => setRefreshKey((key) => key + 1)}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-sky-700 shadow-sm hover:bg-sky-50">
            Refresh
          </button>
        </div>

        <section aria-label="Activity log filters" className="mb-6 rounded-[20px] border border-[#dbe4ef] bg-white p-4 shadow-sm">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            <label className="text-xs font-medium text-slate-600 xl:col-span-2">Search
              <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by user, action or description..." className={inputClass} />
            </label>
            {select('role', 'User role', options.roles, (value) => ROLE_LABELS[value] || value)}
            {select('module', 'Module', options.modules)}
            {select('action', 'Action', options.actions)}
            {select('status', 'Status', options.statuses)}
            <div className="grid grid-cols-2 gap-2 sm:col-span-2 lg:col-span-4 xl:col-span-7 xl:max-w-md">
              <label className="text-xs font-medium text-slate-600">From
                <input type="date" value={filters.date_from} max={filters.date_to || undefined} onChange={updateFilter('date_from')} className={inputClass} />
              </label>
              <label className="text-xs font-medium text-slate-600">To
                <input type="date" value={filters.date_to} min={filters.date_from || undefined} onChange={updateFilter('date_to')} className={inputClass} />
              </label>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <p role="status" className="text-slate-500">{data.total} matching entries</p>
            <button type="button" onClick={clearFilters} className="rounded-lg px-3 py-2 font-medium text-sky-700 hover:bg-sky-50">Clear Filters</button>
          </div>
          {invalidRange && <p role="alert" className="text-xs text-red-700">Choose an end date on or after the start date.</p>}
        </section>

        {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

        <div className="overflow-hidden rounded-[24px] border border-[#dbe4ef] bg-white shadow-sm">
          {loading && data.items.length === 0 ? (
            <div className="py-20 text-center text-sm text-slate-500">Loading...</div>
          ) : data.items.length === 0 ? (
            <div className="py-20 text-center text-sm text-slate-500">No activity found</div>
          ) : (
            <div className="overflow-x-auto [scrollbar-color:#94a3b8_transparent]" tabIndex={0} role="region" aria-label="Activity log table">
              <table className={`w-full min-w-[1100px] text-left ${loading ? 'opacity-60' : ''}`}>
                <thead>
                  <tr className="border-b border-slate-200 bg-[#f5f7fa]">
                    {['Date & Time', 'User', 'Role', 'Module', 'Action', 'Description', 'Status'].map((heading) => (
                      <th key={heading} scope="col" className="whitespace-nowrap px-4 py-3 text-xs font-semibold uppercase tracking-wider text-slate-500">{heading}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((item) => (
                    <tr key={item.id} className="border-b border-slate-200 align-top text-[13px] last:border-b-0 hover:bg-slate-50">
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-500">{formatDate(item.created_at)}</td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-800">{item.actor_name}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${ROLE_STYLES[item.actor_role] || ROLE_STYLES.system}`}>
                          {ROLE_LABELS[item.actor_role] || item.actor_role}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">{item.module}</td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">{item.action}</td>
                      <td className="max-w-[520px] px-4 py-3 text-slate-700">{hideIds(item.description)}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${item.status === 'Success'
                          ? 'bg-emerald-50 text-emerald-800 ring-emerald-200' : 'bg-red-50 text-red-800 ring-red-200'}`}>
                          {item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <TablePagination label="Activity log pagination" total={data.total} page={page} pageSize={pageSize}
            onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
        </div>
      </div>
    </div>
  );
}
