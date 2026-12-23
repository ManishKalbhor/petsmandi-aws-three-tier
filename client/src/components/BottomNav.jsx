import { useContext } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { Heart, Home, MessageCircle, Plus, User } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';

// Pages with their own bottom bar or a full-screen layout don't show the tab bar.
const HIDDEN_ON = [/^\/swipe/, /^\/pet\//, /^\/chat\//, /^\/login/, /^\/register/, /^\/forgot-password/, /^\/sell/, /^\/edit\//];

// App-style tab bar for phones (hidden on tablets and desktops).
export default function BottomNav() {
  const { user } = useContext(AuthContext);
  const { pathname, search } = useLocation();

  if (HIDDEN_ON.some((pattern) => pattern.test(pathname))) return null;

  const onSaved = pathname === '/profile' && search.includes('tab=saved');
  const loginState = (from) => (user ? undefined : { from });

  const tab = (isActive) =>
    `flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-semibold transition ${isActive ? 'text-brand-700' : 'text-gray-500'}`;

  return (
    <>
      {/* Keeps page content from hiding behind the bar */}
      <div className="md:hidden" style={{ height: 'calc(4rem + env(safe-area-inset-bottom))' }} aria-hidden="true" />
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 backdrop-blur md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="mx-auto flex h-16 max-w-md items-stretch px-2">
          <NavLink to="/" end className={({ isActive }) => tab(isActive)}>
            <Home size={22} /> Home
          </NavLink>
          <NavLink to={user ? '/profile?tab=saved' : '/login'} state={loginState('/profile?tab=saved')} className={() => tab(onSaved)}>
            <Heart size={22} /> Saved
          </NavLink>
          <NavLink to={user ? '/sell' : '/login'} state={loginState('/sell')} className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold text-accent-600" aria-label="Sell a pet">
            <span className="-mt-6 grid h-12 w-12 place-items-center rounded-full bg-accent-500 text-white shadow-lift ring-4 ring-white">
              <Plus size={24} />
            </span>
            Sell
          </NavLink>
          <NavLink to={user ? '/chats' : '/login'} state={loginState('/chats')} className={({ isActive }) => tab(isActive && Boolean(user))}>
            <MessageCircle size={22} /> Chats
          </NavLink>
          <NavLink to={user ? '/profile' : '/login'} className={() => tab(pathname === '/profile' && !onSaved)}>
            <User size={22} /> {user ? 'Account' : 'Log in'}
          </NavLink>
        </div>
      </nav>
    </>
  );
}
