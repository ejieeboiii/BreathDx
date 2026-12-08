import { useState } from 'react';
import { Link } from 'react-router-dom';
import AuthShell, { Alert } from '../components/AuthShell';
import { forgotPassword } from '../utils/api';
import { authButtonClass, authInputClass, authLabelClass, errorMessage } from '../utils/authForm';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const res = await forgotPassword(email, 'medical');
      setMessage(res.data.message);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell eyebrow="Healthcare Provider Portal" title="Forgot your password?"
      subtitle="Enter the email you registered with. We will email you a secure link to reset your password.">
      <form onSubmit={submit} className="space-y-5">
        <label className={authLabelClass} htmlFor="forgot-email">Email
          <input id="forgot-email" type="email" required autoComplete="email" value={email}
            onChange={(event) => setEmail(event.target.value)} className={authInputClass} placeholder="provider@hospital.com" />
        </label>
        {message && <Alert type="success">{message} The link expires in 30 minutes and works once.</Alert>}
        {error && <Alert>{error}</Alert>}
        <button type="submit" disabled={busy} className={authButtonClass}>{busy ? 'Sending…' : 'Email me a reset link'}</button>
      </form>
      <p className="text-center text-xs text-slate-500">Patients: use “Forgot password?” in the BreathDx patient app.</p>
      <Link to="/" className="block text-center text-sm font-medium text-sky-700 hover:underline">Back to sign in</Link>
    </AuthShell>
  );
}
