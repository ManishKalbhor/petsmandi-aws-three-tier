import { useContext, useState } from 'react';
import axios from 'axios';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AuthContext } from '../context/AuthContext';
import AuthLayout, { PasswordInput } from '../components/AuthLayout';
import { errorMessage } from '../lib/format';

export default function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const { login, sessionExpired } = useContext(AuthContext);
  const navigate = useNavigate();
  const location = useLocation();
  const returnTo = location.state?.from || '/';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const response = await axios.post('/api/auth/login', { identifier: identifier.trim(), password });
      login(response.data);
      navigate(returnTo, { replace: true });
    } catch (requestError) {
      setError(errorMessage(requestError, 'Login failed. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Log in to chat with sellers, save pets and manage your ads."
      footer={<>New to PetsMandi? <Link to="/register" state={{ from: returnTo }} className="font-semibold text-brand-700 hover:underline">Create an account</Link></>}
    >
      {sessionExpired && !error && <p role="status" className="alert-info mb-4">Your session ended. Please log in again.</p>}
      {error && <p role="alert" className="alert-error mb-4">{error}</p>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="identifier" className="label">Email or mobile number</label>
          <input id="identifier" required autoComplete="username" value={identifier} onChange={(e) => setIdentifier(e.target.value)} className="input" placeholder="you@example.com" />
        </div>
        <PasswordInput id="password" label="Password" value={password} onChange={(e) => setPassword(e.target.value)} />
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm font-medium text-brand-700 hover:underline">Forgot password?</Link>
        </div>
        <button type="submit" disabled={busy} className="btn-primary btn-lg w-full">{busy ? 'Logging in...' : 'Log in'}</button>
      </form>
    </AuthLayout>
  );
}
