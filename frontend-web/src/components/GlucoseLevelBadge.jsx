import { glucoseLabel } from '../utils/reportFilters';

const styles = {
  Normal: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  Borderline: 'bg-amber-50 border-amber-200 text-amber-700',
  High: 'bg-red-50 border-red-200 text-red-700',
  'Danger - High': 'bg-red-100 border-red-300 text-red-900',
  Low: 'bg-cyan-50 border-cyan-200 text-cyan-700',
  'Danger - Low': 'bg-cyan-100 border-cyan-300 text-cyan-900',
};

export default function GlucoseLevelBadge({ level }) {
  const color = styles[level] || 'bg-slate-50 border-slate-200 text-slate-700';
  return (
    <span className={`inline-flex rounded-lg border px-2 py-0.5 text-xs ${color}`}>
      {glucoseLabel(level)}
    </span>
  );
}
