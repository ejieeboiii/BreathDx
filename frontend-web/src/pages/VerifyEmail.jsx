import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthShell, { Alert } from '../components/AuthShell';
import { resendVerification, verifyEmail } from '../utils/api';
import { authButtonClass, authInputClass, authLabelClass, errorMessage } from '../utils/authForm';

// One request per token, even if React runs the effect twice in development.
const requests = new Map();
const verifyOnce = (token) => {
  if (!requests.has(token)) requests.set(token, verifyEmail(token));
  return requests.get(token);
};

export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [state, setState] = useState(() => (token
    ? { status: 'verifying', message: '' }
    : { status: 'error', message: 'This verification link is incomplete. Open the link from your email again.' }));
  const [email, setEmail] = useState('');
  const [resend, setResend] = useState({ busy: false, message: '', error: '' });

  useEffect(() => {
    if (!token) return;
    let active = true;
    verifyOnce(token)
      .then((res) => active && setState({ status: 'success', message: res.data.message }))
      .catch((err) => active && setState({ status: 'error', message: errorMessage(err, 'We could not verify your email.') }));
    return () => { active = false; };
  }, [token]);

  const submitResend = async (event) => {
    event.preventDefault();
    setResend({ busy: true, message: '', error: '' });
    try {
      const res = await resendVerification(email);
      setResend({ busy: false, message: res.data.message, error: '' });
    } catch (err) {
      setResend({ busy: false, message: '', error: errorMessage(err) });
    }
  };

  return (
    <AuthShell eyebrow="Email verification" title={
      state.status === 'verifying' ? 'Verifying your email…' : state.status === 'success' ? 'Email verified' : 'Verification failed'}>
      {state.status === 'verifying' && <p className="text-sm text-slate-600">Please wait a moment.</p>}
      {state.status === 'success' && (
        <>
          <Alert type="success">{state.message}</Alert>
          <Link to="/" className={`${authButtonClass} block text-center`}>Go to sign in</Link>
        </>
      )}
      {state.status === 'error' && (
        <>
          <Alert>{state.message}</Alert>
          <form onSubmit={submitResend} className="space-y-4">
            <p className="text-sm text-slate-600">Enter your email address to receive a new verification link.</p>
            <label className={authLabelClass} htmlFor="resend-email">Email
              <input id="resend-email" type="email" required autoComplete="email" value={email}
                onChange={(event) => setEmail(event.target.value)} className={authInputClass} placeholder="provider@hospital.com" />
            </label>
            {resend.message && <Alert type="success">{resend.message}</Alert>}
            {resend.error && <Alert>{resend.error}</Alert>}
            <button type="submit" disabled={resend.busy} className={authButtonClass}>
              {resend.busy ? 'Sending…' : 'Send a new verification link'}
            </button>
          </form>
          <Link to="/" className="block text-center text-sm font-medium text-sky-700 hover:underline">Back to sign in</Link>
        </>
      )}
    </AuthShell>
  );
}
