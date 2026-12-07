import { useEffect, useRef, useState } from 'react';
import { getMyScan, startMyScan, stopMyScan } from '../utils/api';

export default function PatientScan({ onFinished }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const armedRef = useRef(false);
  const finishRef = useRef(onFinished);
  useEffect(() => { finishRef.current = onFinished; }, [onFinished]);

  useEffect(() => {
    let active = true;
    let timer;
    const poll = async () => {
      try {
        const { data } = await getMyScan();
        if (!active) return;
        setArmed(data.armed);
        if (armedRef.current && !data.armed) {
          setMessage('Scan session ended. Check your latest result below; a session can also expire or be cancelled.');
          finishRef.current?.();
        }
        armedRef.current = data.armed;
      } catch {
        if (active && armedRef.current) setError('Unable to check the device. Reconnect and refresh to check your result.');
      } finally {
        if (active) timer = setTimeout(poll, 3000);
      }
    };
    poll();
    return () => { active = false; clearTimeout(timer); };
  }, []);

  const act = async () => {
    setBusy(true); setError('');
    try {
      const { data } = await (armed ? stopMyScan() : startMyScan());
      armedRef.current = data.armed; setArmed(data.armed); setMessage(data.message);
    } catch (err) {
      setError(err.response?.status === 404
        ? 'Scan control is available through the device server. This results-only server cannot start a device scan.'
        : err.response?.data?.detail || 'Cannot reach the device server. Check your connection and try again.');
    } finally { setBusy(false); }
  };

  return <section aria-label="Start a breath scan" className="rounded-2xl border border-white/10 bg-white/5 p-5 text-white">
    <h2 className="font-semibold">Take a breath scan</h2>
    <p className="mt-2 text-sm text-white/60">Use your assigned prototype on the same network as the device server. Let the sensor warm up and follow your provider’s breath collection instructions.</p>
    <button type="button" disabled={busy} onClick={act} className="mt-4 min-h-11 rounded-xl bg-emerald-600 px-5 text-sm font-medium disabled:opacity-50">
      {busy ? 'Please wait…' : armed ? 'Cancel my scan' : 'Start my scan'}
    </button>
    {armed && <p role="status" className="mt-3 text-sm text-emerald-300">Waiting for the device. Your result will refresh when the session ends.</p>}
    {message && <p role="status" className="mt-3 text-sm text-white/70">{message}</p>}
    {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}
  </section>;
}
