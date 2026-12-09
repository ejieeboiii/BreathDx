import { useEffect, useState } from 'react';
import { getAllReadings, getPatients, addPatient, deletePatient } from '../../utils/api';
import PatientReadingCells from '../../components/PatientReadingCells';
import { ATTENTION, filterPatients, latestPatientReadings, sortPatients, statusCounts } from '../../utils/patientReadings';
import PatientDetailModal from '../../components/PatientDetailModal';
import PatientCredentialsBanner from '../../components/PatientCredentialsBanner';
import TablePagination from '../../components/TablePagination';
import { paginationState } from '../../utils/pagination';
import { TH, THEAD } from '../../utils/tableStyles';

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [readings, setReadings] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [readingsError, setReadingsError] = useState(false);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sortBy, setSortBy] = useState('attention');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ full_name: '', email: '', age: '', gender: 'Male', contact: '', is_diabetic: 'Unknown' });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [newAccountCredentials, setNewAccountCredentials] = useState(null);

  const load = () => Promise.allSettled([getPatients(), getAllReadings()]).then(([patientResult, readingResult]) => {
    setLoadError('');
    if (patientResult.status === 'fulfilled') setPatients(patientResult.value.data);
    else setLoadError('Unable to load patients. Please try again.');
    setReadingsError(readingResult.status === 'rejected');
    setReadings(readingResult.status === 'fulfilled' ? readingResult.value.data : []);
    setLoading(false);
  });
  useEffect(() => { load(); }, []);

  const handle = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setError('');
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const res = await addPatient({ ...form, age: parseInt(form.age, 10) });
      setNewAccountCredentials({
        email: res.data.email, password: res.data.temporary_password, emailSent: res.data.email_sent,
      });
      setForm({ full_name: '', email: '', age: '', gender: 'Male', contact: '', is_diabetic: 'Unknown' });
      setShowForm(false);
      load();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setError(typeof detail === 'string' ? detail
        : Array.isArray(detail) ? detail.map(item => item.msg).join(' ')
        : 'Failed to add patient. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const remove = async (e, id, name) => {
    e.stopPropagation();
    if (!confirm(`Delete patient "${name}"?`)) return;
    await deletePatient(id);
    if (selectedPatient?.id === id) setSelectedPatient(null);
    load();
  };

  const latestByPatient = latestPatientReadings(readings);
  const invalidDates = fromDate && toDate && fromDate > toDate;
  const filteredPatients = sortPatients(filterPatients(patients, readings, {
    search, status: readingsError ? '' : status,
    from: readingsError ? '' : fromDate, to: readingsError ? '' : toDate,
  }), readings, sortBy);
  const counts = statusCounts(patients, readings);
  const chips = [
    { key: '', label: 'All' }, { key: ATTENTION, label: 'Needs attention', alert: true },
    { key: 'Normal', label: 'Normal' }, { key: 'Borderline', label: 'Borderline' }, { key: 'High', label: 'High' },
    { key: 'Danger - High', label: 'Very high' }, { key: 'Low', label: 'Low' }, { key: 'Review required', label: 'Needs review' },
    { key: 'No readings yet', label: 'No readings yet' }, { key: 'Unavailable', label: 'Unavailable' },
  ].map(chip => ({ ...chip, count: chip.key === '' ? counts.all : counts[chip.key] || 0 }))
    .filter(chip => chip.key === '' || chip.key === ATTENTION || chip.count > 0);
  const chooseStatus = (key) => { setStatus(key); setPage(1); };
  const pagination = paginationState(filteredPatients.length, page, pageSize);
  const visiblePatients = filteredPatients.slice(pagination.offset, pagination.end);
  const hasFilters = Boolean(search || status || fromDate || toDate);
  const resetFilters = () => { setSearch(''); setStatus(''); setFromDate(''); setToDate(''); setSortBy('attention'); setPage(1); };
  const inputClass = 'min-h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[13px] focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100';

  if (loading) return <div className="grid min-h-full place-items-center bg-[#eef3f8]"><div className="text-sm text-slate-600">Loading...</div></div>;

  return (
    <div className="min-h-full bg-[#eef3f8] px-4 py-7 text-slate-900 sm:px-6 xl:px-8 xl:py-6 xl:text-[13px]">
      <div className="mx-auto max-w-[1200px]">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 xl:mb-8">
          <div>
            <p className="mb-1 text-xs uppercase tracking-[0.16em] text-sky-700 sm:text-[13px]">Care directory</p>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-[30px]">Patients</h1>
            <p className="mt-1 text-[13px] text-slate-600">{patients.length} registered · select a patient for details</p>
          </div>
          <button onClick={() => setShowForm(!showForm)}
            className="min-h-11 rounded-2xl bg-sky-600 px-4 text-[13px] font-medium text-white transition-colors hover:bg-sky-700 sm:min-w-[160px]">
            + Add Patient
          </button>
        </div>

        {newAccountCredentials && (
          <div className="rounded-2xl bg-slate-900">
            <PatientCredentialsBanner
              email={newAccountCredentials.email}
              password={newAccountCredentials.password}
              title={newAccountCredentials.emailSent
                ? 'Patient account created — temporary credentials emailed'
                : 'Patient account created — email could not be sent'}
              note={newAccountCredentials.emailSent
                ? 'A secure temporary password was emailed to the patient. They must change it at first sign-in; it expires in 72 hours. Shown here once as a backup.'
                : 'Share these temporary credentials with the patient securely. They must change the password at first sign-in.'}
              onDismiss={() => setNewAccountCredentials(null)}
            />
          </div>
        )}

        {showForm && (
          <div className="mb-5 rounded-[20px] border border-[#dbe4ef] bg-white p-5 shadow-sm">
            <h3 className="mb-1 text-[18px] font-semibold">New Patient Account</h3>
            <p className="mb-4 text-[13px] text-slate-500">A secure temporary password is generated and emailed to the patient, who must change it at first sign-in.</p>
            <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {[
                { name: 'full_name', label: 'Full Name', placeholder: 'Juan Dela Cruz', type: 'text' },
                { name: 'email', label: 'Email', placeholder: 'patient@email.com', type: 'email' },
                { name: 'age', label: 'Age', placeholder: '45', type: 'number' },
                { name: 'contact', label: 'Contact (Optional)', placeholder: '09XX-XXX-XXXX', type: 'text' },
              ].map((f) => (
                <div key={f.name}>
                  <label htmlFor={`new-patient-${f.name}`} className="text-xs font-medium uppercase tracking-wider text-slate-600">{f.label}</label>
                  <div className="relative mt-1">
                  <input id={`new-patient-${f.name}`} name={f.name} type={f.type} placeholder={f.placeholder} value={form[f.name]} onChange={handle}
                    required={f.name !== 'contact'}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-[13px] placeholder-slate-500 focus:border-sky-500 focus:outline-none" />
                  </div>
                </div>
              ))}
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-slate-600">Gender</label>
                <select name="gender" value={form.gender} onChange={handle}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-[13px] focus:border-sky-500 focus:outline-none">
                  <option>Male</option><option>Female</option><option>Other</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-slate-600">Diabetes Status</label>
                <select name="is_diabetic" value={form.is_diabetic} onChange={handle}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-[13px] focus:border-sky-500 focus:outline-none">
                  <option>Unknown</option><option>Diabetic</option><option>Non-Diabetic</option>
                </select>
              </div>
              {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700 sm:col-span-2">{error}</div>}
              <div className="flex flex-wrap gap-3 sm:col-span-2">
                <button type="submit" disabled={submitting}
                  className="rounded-xl bg-sky-600 px-6 py-2.5 text-sm font-medium text-white transition-colors hover:bg-sky-700 disabled:opacity-50">
                  {submitting ? 'Saving...' : 'Save Patient'}
                </button>
                <button type="button" onClick={() => setShowForm(false)}
                  className="rounded-xl px-4 py-2.5 text-sm text-slate-600 transition-colors hover:bg-slate-100">Cancel</button>
              </div>
            </form>
          </div>
        )}

        <section aria-label="Patient records" className="overflow-hidden rounded-[20px] border border-[#dbe4ef] bg-white shadow-sm">
          <div className="space-y-3 border-b border-slate-100 p-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(240px,2fr)_1fr_1fr_1fr]">
              <div>
                <label htmlFor="patient-search" className="mb-1 block text-xs font-medium text-slate-600">Search patients</label>
                <div className="relative">
                  <input id="patient-search" type="search" value={search}
                    onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                    placeholder="Search by name or email..." className={`${inputClass} pr-14`} />
                  {search && <button type="button" onClick={() => { setSearch(''); setPage(1); }}
                    aria-label="Clear patient search" className="absolute inset-y-0 right-1 rounded-lg px-2 text-xs font-medium text-sky-700 hover:bg-sky-50">Clear</button>}
                </div>
              </div>
              <div>
                <label htmlFor="patient-sort" className="mb-1 block text-xs font-medium text-slate-600">Sort by</label>
                <select id="patient-sort" value={sortBy} onChange={(e) => { setSortBy(e.target.value); setPage(1); }} className={inputClass}>
                  <option value="attention">Needs attention first</option>
                  <option value="recent">Most recently tested</option>
                  <option value="name">Name (A–Z)</option>
                </select>
              </div>
              <div>
                <label htmlFor="test-from" className="mb-1 block text-xs font-medium text-slate-600">Last tested from</label>
                <input id="test-from" type="date" value={fromDate} max={toDate || undefined} disabled={readingsError}
                  onChange={(e) => { setFromDate(e.target.value); setPage(1); }} className={inputClass} />
              </div>
              <div>
                <label htmlFor="test-to" className="mb-1 block text-xs font-medium text-slate-600">Last tested to</label>
                <input id="test-to" type="date" value={toDate} min={fromDate || undefined} disabled={readingsError}
                  onChange={(e) => { setToDate(e.target.value); setPage(1); }} className={inputClass} />
              </div>
            </div>
            <div role="group" aria-label="Filter by glucose status" className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-medium text-slate-600">Glucose status:</span>
              {chips.map(chip => {
                const active = status === chip.key;
                return <button key={chip.key || 'all'} type="button" aria-pressed={active} disabled={readingsError && chip.key !== ''}
                  onClick={() => chooseStatus(chip.key)}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${active
                    ? 'border-sky-600 bg-sky-600 text-white'
                    : chip.alert && chip.count > 0 ? 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'}`}>
                  {chip.alert && chip.count > 0 && !active && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-red-500" />}
                  {chip.label}
                  <span className={`rounded-full px-1.5 text-[11px] ${active ? 'bg-white/20' : 'bg-slate-100 text-slate-600'}`}>{chip.count}</span>
                </button>;
              })}
            </div>
            {status === ATTENTION && <p className="text-xs text-slate-500">Patients whose latest reading is low, very low, high, very high or needs review.</p>}
            {invalidDates && <p role="alert" className="text-xs text-red-700">Choose an end date on or after the start date.</p>}
            <div className="flex items-center justify-between gap-3 text-xs">
              <p role="status" className="text-slate-500">{filteredPatients.length} of {patients.length} patients</p>
              {hasFilters && <button type="button" onClick={resetFilters} className="rounded-lg px-2 py-1 font-medium text-sky-700 hover:bg-sky-50">Clear all filters</button>}
            </div>
          </div>
          {loadError ? <div role="alert" className="p-6 text-center text-sm text-red-700">{loadError} <button type="button" onClick={load} className="underline">Retry</button></div> : <>
            {readingsError && <p role="alert" className="bg-amber-50 px-4 py-3 text-xs text-amber-800">Latest readings could not be loaded. <button type="button" onClick={load} className="underline">Retry</button></p>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-[13px]">
                <caption className="sr-only">Patient records with latest glucose results</caption>
                <thead className={THEAD}>
                  <tr>{['Patient', 'Estimated glucose (mg/dL)', 'Glucose status', 'Last tested', 'Actions'].map((heading) => <th key={heading} scope="col" className={TH}>{heading}</th>)}</tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visiblePatients.map((patient) => {
                    const latest = latestByPatient.get(String(patient.id));
                    return <tr key={patient.id} className="hover:bg-sky-50/50">
                      <td className="px-4 py-3"><button type="button" onClick={() => setSelectedPatient(patient)} className="text-left font-semibold text-sky-700 hover:underline">{patient.full_name}</button></td>
                      <PatientReadingCells reading={latest} unavailable={readingsError} />
                      <td className="px-4 py-3"><div className="flex items-center gap-2">
                        <button type="button" onClick={() => setSelectedPatient(patient)} aria-label={`View details for ${patient.full_name}`} className="whitespace-nowrap rounded-lg border border-sky-200 px-3 py-2 text-xs font-medium text-sky-700 hover:bg-sky-50">View Details</button>
                        <button type="button" onClick={(e) => remove(e, patient.id, patient.full_name)} aria-label={`Delete patient ${patient.full_name}`} className="rounded-lg px-2 py-2 text-xs text-slate-500 hover:bg-red-50 hover:text-red-700">Delete</button>
                      </div></td>
                    </tr>;
                  })}
                  {!visiblePatients.length && <tr><td colSpan={6} className="px-4 py-12 text-center">
                    <p className="font-medium text-slate-600">{status === ATTENTION && !search && !fromDate && !toDate ? 'No patients need attention right now' : 'No patients found'}</p>
                    <p className="mt-1 text-xs text-slate-500">{status === ATTENTION && !search && !fromDate && !toDate ? 'Every patient’s latest result is within the normal or borderline range.' : hasFilters ? 'Try another name or filter.' : 'Add your first patient to get started.'}</p>
                  </td></tr>}
                </tbody>
              </table>
            </div>
            <TablePagination label="Patient pagination" total={filteredPatients.length} page={pagination.page} pageSize={pageSize}
              onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
          </>}
        </section>
      </div>

      {selectedPatient && (
        <PatientDetailModal
          patient={selectedPatient}
          onClose={() => setSelectedPatient(null)}
        />
      )}
    </div>
  );
}
