import { useContext, useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import AuthLayout, { PasswordInput } from '../components/AuthLayout';
import { errorMessage } from '../lib/format';

const PASSWORD_RULES = [
  { label: '12+ characters', test: (p) => p.length >= 12 },
  { label: 'Uppercase letter', test: (p) => /[A-Z]/.test(p) },
  { label: 'Lowercase letter', test: (p) => /[a-z]/.test(p) },
  { label: 'Number', test: (p) => /\d/.test(p) },
  { label: 'Special character', test: (p) => /[^A-Za-z0-9]/.test(p) }
];

export default function Register() {
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirmPassword: '' });
  const [otp, setOtp] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [verified, setVerified] = useState(false);
  const [devOtp, setDevOtp] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const { login } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = location.state?.from || '/';

  const update = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    if (field === 'phone' || field === 'email') setVerified(false);
    setMessage('');
  };

  const validate = () => {
    if (!/^[A-Za-z\s]+$/.test(form.name.trim())) return 'Enter your full name (letters only).';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) return 'Enter a valid email address.';
    if (!/^[6-9]\d{9}$/.test(form.phone)) return 'Enter a valid 10-digit Indian mobile number.';
    if (!PASSWORD_RULES.every((rule) => rule.test(form.password))) return 'Your password does not meet all the requirements.';
    if (form.password !== form.confirmPassword) return 'Passwords do not match.';
    return '';
  };

  const sendOtp = async () => {
    const validationError = validate();
    if (validationError) return setError(validationError);
    setBusy(true);
    setError('');
    try {
      const response = await axios.post('/api/auth/send-otp', form);
      setDevOtp(response.data?.devOtp || '');
      setOtp('');
      setOtpStep(true);
      setMessage(response.data?.message || 'Verification code sent.');
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to send verification code.'));
    } finally {
      setBusy(false);
    }
  };

  const createAccount = async () => {
    const response = await axios.post('/api/auth/register', form);
    login(response.data);
    navigate(returnTo, { replace: true });
  };

  // Verify the code, then create the account in one step.
  const verifyOtp = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await axios.post('/api/auth/verify-mobile-otp', { phone: form.phone, otp });
      setVerified(true);
      await createAccount();
    } catch (requestError) {
      setError(errorMessage(requestError, 'Unable to verify the code.'));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    const validationError = validate();
    if (validationError) return setError(validationError);
    if (!verified) return sendOtp();
    setBusy(true);
    try {
      await createAccount();
    } catch (requestError) {
      setError(errorMessage(requestError, 'Registration failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title={otpStep ? 'Verify your number' : 'Create your account'}
      subtitle={otpStep ? `Enter the 6-digit code for +91 ${form.phone}.` : 'Join PetsMandi to buy, sell and chat with pet owners.'}
      footer={<>Already have an account? <Link to="/login" state={{ from: returnTo }} className="font-semibold text-brand-700 hover:underline">Log in</Link></>}
    >
      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      {message && !error && !otpStep && <p role="status" className="alert-success mb-4">{message}</p>}

      {otpStep ? (
        <form onSubmit={verifyOtp} className="space-y-4">
          {devOtp && (
            <p className="alert-info justify-center">Your verification code: <strong className="tracking-widest">{devOtp}</strong></p>
          )}
          <input required inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={otp} autoFocus
            onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))} placeholder="••••••" aria-label="6-digit verification code"
            className="input py-4 text-center text-2xl font-bold tracking-[0.5em]" />
          <button disabled={busy || otp.length !== 6} className="btn-primary btn-lg w-full">{busy ? 'Verifying...' : 'Verify & create account'}</button>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={() => setOtpStep(false)} className="font-medium text-gray-500 hover:text-ink">Edit details</button>
            <button type="button" disabled={busy} onClick={sendOtp} className="font-medium text-brand-700 hover:underline disabled:opacity-50">Resend code</button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="name" className="label">Full name</label>
            <input id="name" required autoComplete="name" value={form.name} onChange={(e) => update('name', e.target.value)} className="input" placeholder="Your name" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="email" className="label">Email</label>
              <input id="email" required type="email" autoComplete="email" value={form.email} onChange={(e) => update('email', e.target.value)} className="input" placeholder="you@example.com" />
            </div>
            <div>
              <label htmlFor="phone" className="label">Mobile number</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-500">+91</span>
                <input id="phone" required type="tel" autoComplete="tel-national" value={form.phone}
                  onChange={(e) => update('phone', e.target.value.replace(/\D/g, '').slice(0, 10))} className="input pl-12" placeholder="98765 43210" />
              </div>
            </div>
          </div>
          <div>
            <PasswordInput id="password" label="Password" autoComplete="new-password" value={form.password} onChange={(e) => update('password', e.target.value)} />
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {PASSWORD_RULES.map((rule) => {
                const ok = rule.test(form.password);
                return (
                  <li key={rule.label} className={`badge ${ok ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500'}`}>
                    {ok && <Check size={12} />} {rule.label}
                  </li>
                );
              })}
            </ul>
          </div>
          <PasswordInput id="confirmPassword" label="Confirm password" autoComplete="new-password" value={form.confirmPassword} onChange={(e) => update('confirmPassword', e.target.value)} />
          <button disabled={busy} className="btn-primary btn-lg w-full">{busy ? 'Please wait...' : verified ? 'Create account' : 'Continue'}</button>
        </form>
      )}
    </AuthLayout>
  );
}
