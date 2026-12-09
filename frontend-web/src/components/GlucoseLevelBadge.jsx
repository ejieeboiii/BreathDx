import { glucoseLabel } from '../utils/reportFilters';
import StatusBadge from './StatusBadge';

const GLUCOSE_TONES = {
  Normal: 'green', Borderline: 'amber', High: 'red', 'Danger - High': 'darkRed',
  Low: 'cyan', 'Danger - Low': 'cyan', 'Review required': 'violet',
};

export default function GlucoseLevelBadge({ level }) {
  return <StatusBadge tone={GLUCOSE_TONES[level] || 'slate'}>{glucoseLabel(level)}</StatusBadge>;
}
