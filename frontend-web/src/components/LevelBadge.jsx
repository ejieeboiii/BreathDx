import { LEVEL_LABELS, levelBg, levelColor } from '../utils/monitoring';
import StatusBadge from './StatusBadge';

const ACETONE_TONES = { Normal: 'green', 'Pre-Diabetic': 'amber', Diabetic: 'red' };

// `light` is used by the staff dashboard; the patient web pages keep their dark style.
export default function LevelBadge({ level, light = false }) {
  if (light) return <StatusBadge tone={ACETONE_TONES[level] || 'slate'}>{LEVEL_LABELS[level] || level || 'Unavailable'}</StatusBadge>;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-medium border ${levelBg[level] || 'bg-white/5 border-white/10'} ${levelColor[level] || 'text-white/60'}`}>
      {LEVEL_LABELS[level] || level}
    </span>
  );
}
