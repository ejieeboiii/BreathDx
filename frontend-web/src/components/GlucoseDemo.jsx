import { useState } from 'react';
import samples from '../utils/glucoseDemoSamples.json';

export default function GlucoseDemo() {
  const [sampleIndex, setSampleIndex] = useState(0);

  return (
    <details className="rounded-[24px] border border-[#dbe4ef] bg-white p-5 shadow-sm sm:p-6">
      <summary className="cursor-pointer font-semibold text-slate-900">Glucose Demo</summary>
      <p className="mt-3 text-sm text-slate-600">
        Predictions come from an experimental model fitted to dataset.csv sample values. Demo results are for illustration only.
      </p>
      <div className="mt-4 flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Sample acetone
          <select
            value={sampleIndex}
            onChange={(event) => setSampleIndex(Number(event.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900"
          >
            {samples.map(({ acetonePpm }, index) => (
              <option key={acetonePpm} value={index}>{acetonePpm} ppm</option>
            ))}
          </select>
        </label>
        <div aria-live="polite" className="rounded-lg bg-sky-50 px-4 py-2 text-slate-900">
          <p className="text-xs text-slate-600">Demo estimate</p>
          <p className="font-semibold">{samples[sampleIndex].estimatedGlucose.toFixed(2)} mg/dL</p>
        </div>
      </div>
    </details>
  );
}
