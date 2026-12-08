import { Link } from 'react-router-dom';

export function Alert({ type = 'error', children }) {
  const tone = {
    error: 'bg-red-50 border-red-200 text-red-700',
    success: 'bg-emerald-50 border-emerald-200 text-emerald-800',
    info: 'bg-sky-50 border-sky-200 text-sky-800',
  }[type];
  return <div role={type === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${tone}`}>{children}</div>;
}

/** Branded single-card layout for the public account pages (verify, forgot, reset). */
export default function AuthShell({ eyebrow, title, subtitle, children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-[#eff3f8] bg-[linear-gradient(#eaf2f8_1px,transparent_1px),linear-gradient(90deg,#eaf2f8_1px,transparent_1px)] bg-[size:64px_64px] px-4 py-10 text-slate-900">
      <div className="w-full max-w-[480px]">
        <Link to="/" className="mb-6 flex items-center justify-center gap-3">
          <img src={`${import.meta.env.BASE_URL}breathdx-icon.svg`} alt="BreathDx logo" className="h-11 w-11 rounded-2xl shadow-lg shadow-sky-500/30" />
          <div>
            <p className="text-xl font-bold tracking-tight">BreathDx</p>
            <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-slate-500">Health Monitoring System</p>
          </div>
        </Link>
        <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/80 sm:p-9">
          {eyebrow && <p className="text-xs font-bold uppercase tracking-[0.24em] text-sky-700">{eyebrow}</p>}
          <h1 className="mt-2 text-2xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-slate-600">{subtitle}</p>}
          <div className="mt-6 space-y-5">{children}</div>
        </div>
      </div>
    </main>
  );
}
