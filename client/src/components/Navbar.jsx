import { useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { Bell, Heart, LogOut, MessageCircle, Plus, ShieldCheck, User } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import Logo from './Logo';
import SearchField from './SearchField';
import { timeAgo } from '../lib/format';

function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ items: [], unread: 0 });
  const ref = useRef(null);

  useEffect(() => {
    let active = true;
    const load = () => axios.get('/api/notifications')
      .then((res) => { if (active) setData(res.data); })
      .catch(() => {});
    load();
    const timer = window.setInterval(load, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => { if (!ref.current?.contains(event.target)) setOpen(false); };
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next && data.unread > 0) {
      axios.patch('/api/notifications/read-all')
        .then(() => setData((current) => ({ ...current, unread: 0 })))
        .catch(() => {});
    }
  };

  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={toggle} aria-label={`Notifications${data.unread ? ` (${data.unread} unread)` : ''}`} aria-expanded={open}
        className="relative grid h-10 w-10 place-items-center rounded-xl text-gray-600 hover:bg-gray-100 hover:text-ink">
        <Bell size={20} />
        {data.unread > 0 && (
          <span className="absolute right-1.5 top-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-lift">
          <p className="border-b border-gray-100 px-4 py-3 text-sm font-semibold">Notifications</p>
          <div className="max-h-96 overflow-y-auto">
            {data.items.length === 0 && <p className="px-4 py-8 text-center text-sm text-gray-500">You're all caught up.</p>}
            {data.items.map((item) => (
              <Link key={item._id} to={item.link || '/profile'} onClick={() => setOpen(false)}
                className={`block border-b border-gray-50 px-4 py-3 hover:bg-gray-50 ${item.read ? '' : 'bg-brand-50/60'}`}>
                <p className="text-sm font-semibold text-ink">{item.title}</p>
                <p className="mt-0.5 text-xs text-gray-600">{item.message}</p>
                <p className="mt-1 text-[11px] text-gray-400">{timeAgo(item.createdAt)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function AdminLink() {
  const [pending, setPending] = useState(0);

  useEffect(() => {
    let active = true;
    const load = () => axios.get('/api/admin/stats')
      .then((res) => { if (active) setPending(res.data.PENDING || 0); })
      .catch(() => {});
    load();
    const timer = window.setInterval(load, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);

  return (
    <NavLink to="/admin" aria-label={`Ad review${pending ? ` (${pending} waiting)` : ''}`} title="Ad review"
      className={({ isActive }) => `relative grid h-10 w-10 place-items-center rounded-xl transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-100 hover:text-ink'}`}>
      <ShieldCheck size={20} />
      {pending > 0 && (
        <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-accent-500 px-1 text-[10px] font-bold text-white">
          {pending > 9 ? '9+' : pending}
        </span>
      )}
    </NavLink>
  );
}

// Home passes its own search state so results update in place.
// Other pages keep local state and go to the home page on search.
export default function Navbar({ search, setSearch, location, setLocation, handleSearch, hideSearch = false }) {
  const { user, logout } = useContext(AuthContext);
  const navigate = useNavigate();
  const [localSearch, setLocalSearch] = useState('');

  const controlled = typeof handleSearch === 'function';
  const searchValue = controlled ? search ?? '' : localSearch;
  const updateSearch = controlled ? setSearch : setLocalSearch;

  const onSubmit = (event) => {
    event.preventDefault();
    if (controlled) return handleSearch();
    const query = localSearch.trim();
    navigate(query ? `/?search=${encodeURIComponent(query)}` : '/');
  };

  const onLogout = () => {
    logout();
    navigate('/', { replace: true });
  };

  const iconLink = ({ isActive }) =>
    `grid h-10 w-10 place-items-center rounded-xl transition ${isActive ? 'bg-brand-50 text-brand-700' : 'text-gray-600 hover:bg-gray-100 hover:text-ink'}`;

  return (
    <header style={{ paddingTop: 'env(safe-area-inset-top)' }} className="sticky top-0 z-30 border-b border-gray-200/70 bg-white/85 backdrop-blur-md">
      <div className="container-page flex h-16 items-center gap-3">
        <Logo className="shrink-0" />

        {!hideSearch && (
          <form onSubmit={onSubmit} className="mx-auto hidden max-w-xl flex-1 md:block" role="search">
            <SearchField
              value={searchValue}
              onChange={updateSearch}
              className="rounded-full border border-gray-200 bg-gray-50 transition focus-within:border-brand-400 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-100"
              inputClassName="py-2.5 pr-10 text-sm"
            />
          </form>
        )}

        <nav className="ml-auto flex items-center gap-1 sm:gap-1.5">
          {user ? (
            <>
              {user.role === 'ADMIN' && <AdminLink />}
              <NavLink to="/chats" className={({ isActive }) => `hidden md:grid ${iconLink({ isActive })}`} aria-label="Chats" title="Chats"><MessageCircle size={20} /></NavLink>
              <NotificationBell />
              <NavLink to="/profile?tab=saved" className={() => `hidden md:grid ${iconLink({ isActive: false })}`} aria-label="Saved pets" title="Saved pets"><Heart size={20} /></NavLink>
              <NavLink to="/profile" end className={({ isActive }) => `hidden md:grid ${iconLink({ isActive })}`} aria-label="My account" title={user.name || 'My account'}><User size={20} /></NavLink>
              <button type="button" onClick={onLogout} className="hidden h-10 w-10 place-items-center rounded-xl text-gray-600 hover:bg-gray-100 hover:text-ink md:grid" aria-label="Log out" title="Log out">
                <LogOut size={20} />
              </button>
            </>
          ) : (
            <Link to="/login" className="btn-ghost">Log in</Link>
          )}
          <Link to={user ? '/sell' : '/login'} state={user ? undefined : { from: '/sell' }} className="btn-accent ml-1 hidden rounded-full px-4 md:inline-flex">
            <Plus size={18} />
            <span>Sell a pet</span>
          </Link>
        </nav>
      </div>

    </header>
  );
}
