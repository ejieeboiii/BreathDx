import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthShell, { Alert } from '../components/AuthShell';
import { resetPassword } from '../utils/api';
import { authButtonClass, authInputClass, authLabelClass, errorMessage, passwordProblems } from '../utils/authForm';

/** Opened from the emailed link. Works for providers and patients (the role comes from the link). */
export default function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  const problems = passwordProblems(password);

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (problems.length) return setError(`Your password needs ${problems.join(', ')}.`);
    if (password !== confirm) return setError('The two passwords do not match.');
    setBusy(true);
    try {
      const res = await resetPassword(token, password);
      setDone(res.data);
    } catch (err) {
      setError(errorMessage(err, 'We could not reset your password.'));
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthShell eyebrow="Password reset" title="Link incomplete">
        <Alert>This reset link is incomplete. Open the link from your email again, or request a new one.</Alert>
        <Link to="/forgot-password" className={`${authButtonClass} block text-center`}>Request a new link</Link>
      </AuthShell>
    );
  }

  if (done) {
    return (
      <AuthShell eyebrow="Password reset" title="Password updated">
        <Alert type="success">{done.message}</Alert>
        {done.role === 'medical'
          ? <Link to="/" className={`${authButtonClass} block text-center`}>Go to sign in</Link>
          : <p className="text-sm text-slate-600">You can close this page and return to the BreathDx app.</p>}
      </AuthShell>
    );
  }

  return (
    <AuthShell eyebrow="Password reset" title="Choose a new password"
      subtitle="Use at least 8 characters, including a letter and a number.">
      <form onSubmit={submit} className="space-y-5">
        <label className={authLabelClass} htmlFor="new-password">New password
          <input id="new-password" type={show ? 'text' : 'password'} required autoComplete="new-password" value={password}
            onChange={(event) => setPassword(event.target.value)} className={authInputClass} />
        </label>
        <label className={authLabelClass} htmlFor="confirm-password">Confirm new password
          <input id="confirm-password" type={show ? 'text' : 'password'} required autoComplete="new-password" value={confirm}
            onChange={(event) => setConfirm(event.target.value)} className={authInputClass} />
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={show} onChange={(event) => setShow(event.target.checked)} /> Show passwords
        </label>
        {password && problems.length > 0 && <p className="text-xs text-amber-700">Still needed: {problems.join(', ')}.</p>}
        {error && <Alert>{error}</Alert>}
        <button type="submit" disabled={busy} className={authButtonClass}>{busy ? 'Saving…' : 'Save new password'}</button>
      </form>
      <Link to="/forgot-password" className="block text-center text-sm font-medium text-sky-700 hover:underline">Need a new link?</Link>
    </AuthShell>
  );
}
