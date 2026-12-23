import { useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import AuthLayout, { PasswordInput } from '../components/AuthLayout';
import { errorMessage } from '../lib/format';

const SUBTITLES = {
  1: "Enter your account's email and we'll send you a verification code.",
  2: 'Enter the 6-digit code we sent to your email.',
  3: 'Choose a new password: 12+ characters with upper and lower case, a number and a symbol.',
  4: ''
};

export default function ForgotPassword() {
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const run = (action) => async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (requestError) {
      setError(errorMessage(requestError, 'Something went wrong. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const requestOtp = run(async () => {
    const response = await axios.post('/api/auth/forgot-password', { email });
    setDevOtp(response.data?.devOtp || '');
    setMessage(response.data?.message || 'Verification code sent.');
    setStep(2);
  });

  const verifyOtp = run(async () => {
    await axios.post('/api/auth/verify-reset-otp', { email, otp });
    setMessage('');
    setStep(3);
  });

  const resetPassword = run(async () => {
    await axios.post('/api/auth/reset-password', { email, password, confirmPassword });
    setStep(4);
  });

  return (
    <AuthLayout
      title={step === 4 ? 'Password updated' : 'Reset your password'}
      subtitle={SUBTITLES[step]}
      footer={step !== 4 && <Link to="/login" className="font-semibold text-brand-700 hover:underline">Back to log in</Link>}
    >
      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      {message && !error && <p role="status" className="alert-success mb-4">{message}</p>}

      {step === 1 && (
        <form onSubmit={requestOtp} className="space-y-4">
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input id="email" required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="input" placeholder="you@example.com" />
          </div>
          <button disabled={busy} className="btn-primary btn-lg w-full">{busy ? 'Sending...' : 'Send code'}</button>
        </form>
      )}

      {step === 2 && (
        <form onSubmit={verifyOtp} className="space-y-4">
          {devOtp && <p className="alert-info justify-center">Demo code (no email sent): <strong className="tracking-widest">{devOtp}</strong></p>}
          <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} autoFocus
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder="••••••" aria-label="6-digit verification code"
            className="input py-4 text-center text-2xl font-bold tracking-[0.5em]" />
          <button disabled={busy || otp.length !== 6} className="btn-primary btn-lg w-full">{busy ? 'Verifying...' : 'Verify code'}</button>
        </form>
      )}

      {step === 3 && (
        <form onSubmit={resetPassword} className="space-y-4">
          <PasswordInput id="password" label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordInput id="confirmPassword" label="Confirm new password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          <button disabled={busy} className="btn-primary btn-lg w-full">{busy ? 'Saving...' : 'Save new password'}</button>
        </form>
      )}

      {step === 4 && (
        <div className="space-y-6 text-center">
          <CheckCircle2 size={56} className="mx-auto text-emerald-500" />
          <p className="text-gray-600">You can now log in with your new password. You've been logged out on all other devices.</p>
          <Link to="/login" className="btn-primary btn-lg w-full">Log in</Link>
        </div>
      )}
    </AuthLayout>
  );
}
