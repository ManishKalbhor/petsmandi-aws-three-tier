import { useState } from 'react';
import { Eye, EyeOff, ShieldCheck, MessageCircle, PawPrint } from 'lucide-react';
import Logo from './Logo';
import BackButton from './BackButton';

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?auto=format&fit=crop&w=1200&q=75';

// Split layout for login / register / password reset.
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden lg:block">
        <img src={HERO_IMAGE} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-brand-900/90 via-brand-900/40 to-brand-900/10" />
        <div className="relative flex h-full flex-col justify-between p-10 text-white">
          <Logo light />
          <div className="max-w-md space-y-5">
            <h2 className="text-4xl font-extrabold leading-tight">Every pet deserves a loving home.</h2>
            <ul className="space-y-3 text-sm text-white/85">
              <li className="flex items-center gap-3"><ShieldCheck size={18} className="text-accent-200" /> Verified sellers and secure payments</li>
              <li className="flex items-center gap-3"><MessageCircle size={18} className="text-accent-200" /> Chat with owners before you decide</li>
              <li className="flex items-center gap-3"><PawPrint size={18} className="text-accent-200" /> Dogs, cats, birds, fish and more</li>
            </ul>
          </div>
        </div>
      </aside>

      <main className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center justify-between">
            <BackButton />
            <div className="lg:hidden"><Logo /></div>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-gray-500">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <div className="mt-8 text-center text-sm text-gray-500">{footer}</div>}
        </div>
      </main>
    </div>
  );
}

export function PasswordInput({ id, label, value, onChange, autoComplete = 'current-password', placeholder, hint }) {
  const [visible, setVisible] = useState(false);

  return (
    <div>
      <label htmlFor={id} className="label">{label}</label>
      <div className="relative">
        <input
          id={id}
          required
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          className="input pr-11"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          className="absolute inset-y-0 right-0 grid w-11 place-items-center text-gray-400 hover:text-gray-600"
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
        >
          {visible ? <EyeOff size={18} /> : <Eye size={18} />}
        </button>
      </div>
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}
