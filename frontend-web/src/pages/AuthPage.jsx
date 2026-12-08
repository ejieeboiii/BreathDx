import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { consumeAuthNotice } from '../utils/authNotice';
import { resendVerification } from '../utils/api';

export default function AuthPage() {
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [isRegistering, setIsRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [resending, setResending] = useState(false);
  const { login, register } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    const authNotice = consumeAuthNotice();
    if (authNotice?.message) setNotice(authNotice);
  }, []);

  useEffect(() => {
    if (notice?.type !== 'success') return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const handle = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setNotice(null);
    setUnverifiedEmail('');
    setLoading(true);
    try {
      if (isRegistering) {
        const result = await register(form.fullName, form.email, form.password);
        // New accounts must verify their email before the first sign-in.
        setIsRegistering(false);
        setForm({ fullName: '', email: form.email, password: '' });
        setNotice({ type: result.email_sent ? 'info' : 'warning', message: result.message });
        if (!result.email_sent) setUnverifiedEmail(form.email);
        return;
      }
      await login(form.email, form.password, 'medical');
      navigate('/medical/dashboard');
    } catch (err) {
      if (!isRegistering && err.response?.status === 403) setUnverifiedEmail(form.email);
      const detail = err.response?.data?.detail;
      const message = Array.isArray(detail)
        ? detail.map((item) => item.msg).join(', ')
        : detail || (err.request && !err.response
          ? 'Cannot reach the server. Start the backend (uvicorn) on port 8001.'
          : 'Something went wrong. Please try again.');
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    setResending(true);
    try {
      const res = await resendVerification(unverifiedEmail);
      setError('');
      setNotice({ type: 'info', message: res.data.message });
    } catch {
      setError('Could not send the verification email. Please try again shortly.');
    } finally {
      setResending(false);
    }
  };

  const labelClass = 'block text-xs font-bold uppercase tracking-[0.14em] text-slate-500';
  const inputClass = 'mt-3 w-full rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-slate-900 shadow-sm placeholder:text-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-100';

  return (
    <main className="min-h-screen bg-[#eff3f8] text-slate-900 lg:grid lg:grid-cols-[52.5%_47.5%]">
      <section className="bg-[#f6f8fa] bg-[linear-gradient(#eaf2f8_1px,transparent_1px),linear-gradient(90deg,#eaf2f8_1px,transparent_1px)] bg-[size:64px_64px] px-6 py-8 sm:px-12 lg:px-[8.4%] lg:py-10">
        <div className="flex items-center gap-3">
          <img src={`${import.meta.env.BASE_URL}breathdx-icon.svg`} alt="BreathDx logo" className="h-12 w-12 shrink-0 rounded-2xl shadow-lg shadow-sky-500/30" />
          <div>
            <p className="text-xl font-bold tracking-tight">BreathDx</p>
            <p className="text-[11px] font-bold uppercase tracking-[0.24em] text-slate-500">Health Monitoring System</p>
          </div>
        </div>

        <div className="mt-12 lg:mt-[13vh]">
          <p className="text-sm font-bold uppercase tracking-[0.3em] text-sky-700">Breathe today,</p>
          <h1 className="mt-4 text-4xl font-bold leading-[1.04] tracking-tight sm:text-5xl xl:text-6xl">
            A <span className="text-sky-700">Healthier</span><br />Tomorrow
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-slate-600 sm:text-lg">
            Non-invasive diabetes monitoring system using breath analysis for a healthier you.
          </p>

          <ul className="mt-10 hidden flex-wrap gap-x-8 gap-y-4 sm:flex">
            {[
              { title: 'Safe', text: 'Non-invasive', icon: '+', tone: 'bg-sky-100 text-sky-700' },
              { title: 'Real-time', text: 'Instant results', icon: '○', tone: 'bg-emerald-100 text-emerald-700' },
              { title: 'Track', text: 'Monitor your trends', icon: '⌃', tone: 'bg-indigo-100 text-indigo-700' },
            ].map(({ title, text, icon, tone }) => (
              <li key={title} className="flex items-center gap-3">
                <span aria-hidden="true" className={`grid h-10 w-10 place-items-center rounded-xl text-lg font-bold ${tone}`}>{icon}</span>
                <div>
                  <p className="text-sm font-bold">{title}</p>
                  <p className="text-xs text-slate-600">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex justify-center px-6 py-10 sm:px-12 lg:items-center lg:px-[9%] lg:pb-10 lg:pt-[22vh]">
        <div className="w-full max-w-[560px] rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-200/80 sm:p-10">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-sky-700">Healthcare Provider Portal</p>
          <h2 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
            {isRegistering ? 'Create your account' : 'Sign in to your account'}
          </h2>
          <p className="mt-2 text-sm text-slate-600">Access clinic monitoring tools and patient records.</p>

          <div className="mb-7 mt-7 grid grid-cols-2 rounded-2xl bg-[#eef2f7] p-1" aria-label="Account options" role="group">
            {['Login', 'Register'].map((mode) => {
              const registerMode = mode === 'Register';
              const active = isRegistering === registerMode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={active}
                  disabled={loading}
                  onClick={() => {
                    if (active) return;
                    setForm({ fullName: '', email: '', password: '' });
                    setIsRegistering(registerMode);
                    setShowPassword(false);
                    setError('');
                    setNotice(null);
                    setUnverifiedEmail('');
                  }}
                  className={`rounded-xl py-2.5 text-sm font-medium ${active ? 'bg-sky-600 text-white shadow-lg shadow-sky-600/25' : 'text-slate-600 hover:text-slate-900'}`}
                >
                  {mode}
                </button>
              );
            })}
          </div>

          <form key={isRegistering ? 'register' : 'login'} onSubmit={submit} className="space-y-5">
            {isRegistering && (
              <div>
                <label className={labelClass} htmlFor="provider-name">Full name</label>
                <input id="provider-name" name="fullName" autoComplete="name" value={form.fullName} onChange={handle} required className={inputClass} />
              </div>
            )}
            <div>
              <label className={labelClass} htmlFor="provider-email">Email</label>
              <input id="provider-email" name="email" type="email" autoComplete="email" placeholder="provider@hospital.com" value={form.email} onChange={handle} required className={inputClass} />
            </div>
            <div>
              <label className={labelClass} htmlFor="provider-password">Password</label>
              <div className="relative mt-3">
                <input id="provider-password" name="password" type={showPassword ? 'text' : 'password'} autoComplete={isRegistering ? 'new-password' : 'current-password'} placeholder="********" value={form.password} onChange={handle} required className={`${inputClass} !mt-0 pr-20`} />
                <button type="button" className="absolute inset-y-0 right-0 px-4 text-xs font-semibold text-slate-500 hover:text-sky-700" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'}>
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              {isRegistering ? (
                <p className="mt-2 text-xs text-slate-500">At least 8 characters, including a letter and a number.</p>
              ) : (
                <Link to="/forgot-password" className="mt-2 inline-block text-xs font-semibold text-sky-700 hover:underline">Forgot password?</Link>
              )}
            </div>

            {notice && (
              <div
                role="alert"
                className={`rounded-xl px-4 py-3 text-sm border ${
                  notice.type === 'success'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800'
                    : notice.type === 'info'
                      ? 'bg-sky-500/10 border-sky-500/30 text-sky-800'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p>{notice.message}</p>
                  <button
                    type="button"
                    onClick={() => setNotice(null)}
                    className="text-slate-500 hover:text-slate-900 shrink-0"
                    aria-label="Dismiss"
                  >
                    ×
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div role="alert" className="bg-red-500/10 border border-red-500/20 rounded-xl px-4 py-3 text-red-700 text-sm">
                {error}
              </div>
            )}

            {unverifiedEmail && (
              <button type="button" onClick={resend} disabled={resending}
                className="w-full rounded-xl border border-sky-200 bg-sky-50 py-2.5 text-sm font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50">
                {resending ? 'Sending…' : 'Resend verification email'}
              </button>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-sky-600 py-3.5 font-semibold text-white shadow-lg shadow-sky-600/30 transition-colors hover:bg-sky-700 disabled:opacity-50"
            >
              {loading ? 'Please wait…' : isRegistering ? 'Register as Provider' : 'Login as Provider'}
            </button>
          </form>
        </div>
      </section>
    </main>
  );
}
