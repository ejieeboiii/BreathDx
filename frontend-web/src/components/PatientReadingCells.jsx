import GlucoseLevelBadge from './GlucoseLevelBadge';
import { estimatedGlucose, readingDate } from '../utils/patientReadings';

export default function PatientReadingCells({ reading, unavailable = false }) {
  const glucose = estimatedGlucose(reading);
  return <>
    <td className="px-4 py-3">{unavailable ? 'Unavailable' : !reading ? 'No readings yet' : glucose === null ? 'Estimate unavailable' : `${glucose} mg/dL`}</td>
    <td className="px-4 py-3">{!unavailable && glucose !== null ? <GlucoseLevelBadge level={reading.glucose_level} /> : <span className="text-slate-500">{unavailable || reading ? 'Unavailable' : 'No readings yet'}</span>}</td>
    <td className="px-4 py-3 text-xs text-slate-500">{unavailable ? '—' : readingDate(reading)}</td>
  </>;
}
