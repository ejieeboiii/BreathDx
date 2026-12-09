// One badge style for every status in the staff dashboard: a coloured dot plus a short label.
const TONES = {
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  darkRed: 'bg-red-100 text-red-900 ring-red-300',
  cyan: 'bg-cyan-50 text-cyan-800 ring-cyan-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  slate: 'bg-slate-50 text-slate-600 ring-slate-200',
};
const DOTS = { green: 'bg-emerald-500', amber: 'bg-amber-500', red: 'bg-red-500', darkRed: 'bg-red-700', cyan: 'bg-cyan-500', violet: 'bg-violet-500', slate: 'bg-slate-400' };

export default function StatusBadge({ tone = 'slate', children }) {
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${TONES[tone] || TONES.slate}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${DOTS[tone] || DOTS.slate}`} />
      {children}
    </span>
  );
}
