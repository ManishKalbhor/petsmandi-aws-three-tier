import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { Heart, Info, MapPin, RotateCcw, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import Navbar from '../components/Navbar';
import BackButton from '../components/BackButton';
import HeartBurst from '../components/HeartBurst';
import { PLACEHOLDER_IMAGE, errorMessage, formatAge, formatPrice } from '../lib/format';
import { TRAITS, genderOf } from '../lib/petOptions';
import { prefersReducedMotion } from '../lib/motion';

const CATEGORIES = [
  { value: '', label: 'All' },
  { value: 'Dog', label: 'Dogs' },
  { value: 'Cat', label: 'Cats' },
  { value: 'Bird', label: 'Birds' },
  { value: 'Fish', label: 'Fish' },
  { value: 'Other', label: 'Others' }
];

const SWIPE_DISTANCE = 110;   // px needed to count as a swipe
const PAGE_SIZE = 20;

// One pet card. The top card follows your finger; cards behind it sit lower and smaller.
function SwipeCard({ pet, depth, drag, leaving }) {
  const traits = TRAITS.filter((trait) => pet.traits?.includes(trait.value)).slice(0, 2);
  const gender = genderOf(pet.gender);
  const isTop = depth === 0;

  let transform = `translateY(${depth * 14}px) scale(${1 - depth * 0.05})`;
  let transition = 'transform 0.3s ease';
  if (isTop) {
    if (leaving) {
      const dir = leaving === 'right' ? 1 : -1;
      transform = `translateX(${dir * 140}%) translateY(${drag.y * 0.3}px) rotate(${dir * 24}deg)`;
      transition = 'transform 0.32s ease-in';
    } else {
      // 3D: lean into the direction you drag.
      transform = `perspective(900px) translateX(${drag.x}px) translateY(${drag.y * 0.25}px) rotate(${drag.x / 16}deg) rotateY(${drag.x / 28}deg)`;
      transition = drag.active ? 'none' : 'transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1.2)';
    }
  }

  const likeOpacity = isTop ? Math.min(1, Math.max(0, drag.x / SWIPE_DISTANCE)) : 0;
  const skipOpacity = isTop ? Math.min(1, Math.max(0, -drag.x / SWIPE_DISTANCE)) : 0;

  return (
    <div
      className="absolute inset-0 select-none overflow-hidden rounded-3xl bg-gray-900 shadow-lift"
      style={{ transform, transition, zIndex: 10 - depth, willChange: isTop ? 'transform' : undefined }}
      aria-hidden={!isTop}
    >
      <img src={pet.images?.[0] || PLACEHOLDER_IMAGE} alt={isTop ? pet.title : ''} draggable={false} className="h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-transparent" />

      {/* SAVE / SKIP stamps while dragging */}
      <span className="absolute left-5 top-6 -rotate-12 rounded-xl border-4 border-emerald-400 px-3 py-1 text-2xl font-black tracking-wider text-emerald-400" style={{ opacity: likeOpacity }}>SAVE</span>
      <span className="absolute right-5 top-6 rotate-12 rounded-xl border-4 border-red-400 px-3 py-1 text-2xl font-black tracking-wider text-red-400" style={{ opacity: skipOpacity }}>SKIP</span>

      <div className="absolute inset-x-0 bottom-0 p-5 text-white">
        <div className="flex flex-wrap gap-1.5">
          {pet.vaccinated === 'YES' && <span className="badge bg-emerald-500/90 text-white">✓ Vaccinated</span>}
          {gender && ['MALE', 'FEMALE'].includes(pet.gender) && <span className="badge bg-white/20 text-white backdrop-blur">{gender.symbol} {gender.label}</span>}
          {traits.map((trait) => <span key={trait.value} className="badge bg-white/20 text-white backdrop-blur">{trait.emoji} {trait.label}</span>)}
        </div>
        <p className="mt-3 text-3xl font-extrabold">{formatPrice(pet.price)}</p>
        <h2 className="mt-0.5 line-clamp-2 text-lg font-semibold leading-snug">{pet.title}</h2>
        <p className="mt-1 flex items-center gap-3 text-sm text-white/80">
          <span>{pet.breed} · {formatAge(pet.age)}</span>
          <span className="flex min-w-0 items-center gap-1"><MapPin size={13} className="shrink-0" /><span className="truncate">{pet.location}</span></span>
        </p>
      </div>
    </div>
  );
}

export default function Swipe() {
  const { user } = useContext(AuthContext);
  const toast = useToast();
  const navigate = useNavigate();

  const [category, setCategory] = useState('');
  const [pets, setPets] = useState([]);
  const [index, setIndex] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drag, setDrag] = useState({ x: 0, y: 0, active: false });
  const [leaving, setLeaving] = useState(null);
  const [savedCount, setSavedCount] = useState(0);
  const [burst, setBurst] = useState(0);
  const [showLoginHint, setShowLoginHint] = useState(false);
  const start = useRef(null);
  const savedIds = useRef(new Set());
  const loadingMore = useRef(false);

  const loadPage = useCallback(async (pageNumber, reset = false) => {
    if (loadingMore.current) return;
    loadingMore.current = true;
    if (reset) { setLoading(true); setError(''); }
    try {
      const { data } = await axios.get('/api/pets', { params: { category, page: pageNumber, limit: PAGE_SIZE } });
      // Skip pets that are already saved.
      const fresh = data.items.filter((pet) => !savedIds.current.has(String(pet._id)));
      setPets((current) => (reset ? fresh : [...current, ...fresh]));
      setPage(data.page);
      setHasMore(data.hasMore);
    } catch (err) {
      if (reset) setError(errorMessage(err, 'Unable to load pets.'));
    } finally {
      loadingMore.current = false;
      if (reset) setLoading(false);
    }
  }, [category]);

  // Load saved pets once (to skip them), then the first page.
  useEffect(() => {
    let active = true;
    const init = async () => {
      if (user) {
        try {
          const { data } = await axios.get('/api/wishlist');
          savedIds.current = new Set(data.map((pet) => String(pet._id)));
        } catch { /* not critical */ }
      }
      if (!active) return;
      setIndex(0);
      loadPage(1, true);
    };
    init();
    return () => { active = false; };
  }, [user, loadPage]);

  // Fetch more before running out.
  useEffect(() => {
    if (!loading && hasMore && pets.length - index < 5) loadPage(page + 1);
  }, [index, pets.length, hasMore, loading, page, loadPage]);

  const current = pets[index];

  const save = async (pet) => {
    setBurst((n) => n + 1);
    if (!user) {
      setShowLoginHint(true);
      return;
    }
    try {
      await axios.put(`/api/wishlist/${pet._id}`);
      savedIds.current.add(String(pet._id));
      setSavedCount((n) => n + 1);
    } catch (err) {
      toast(errorMessage(err, 'Unable to save this pet.'), 'error');
    }
  };

  const swipe = useCallback((direction) => {
    if (!current || leaving) return;
    if (direction === 'right') save(current);
    const finish = () => {
      setLeaving(null);
      setDrag({ x: 0, y: 0, active: false });
      setIndex((i) => i + 1);
    };
    if (prefersReducedMotion()) { finish(); return; }
    setLeaving(direction);
    window.setTimeout(finish, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, leaving]);

  const undo = () => {
    if (index === 0 || leaving) return;
    setIndex((i) => i - 1);
    setDrag({ x: 0, y: 0, active: false });
  };

  // Keyboard: ← skip, → save, Enter details.
  useEffect(() => {
    const onKey = (event) => {
      if (event.target.closest?.('input, textarea, select')) return;
      if (event.key === 'ArrowRight') swipe('right');
      if (event.key === 'ArrowLeft') swipe('left');
      if (event.key === 'Enter' && current) navigate(`/pet/${current._id}`);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [swipe, current, navigate]);

  // Dragging the top card (finger or mouse).
  const onPointerDown = (event) => {
    if (leaving) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    start.current = { x: event.clientX, y: event.clientY, time: Date.now() };
    setDrag({ x: 0, y: 0, active: true });
  };
  const onPointerMove = (event) => {
    if (!start.current) return;
    setDrag({ x: event.clientX - start.current.x, y: event.clientY - start.current.y, active: true });
  };
  const onPointerUp = (event) => {
    if (!start.current) return;
    const dx = event.clientX - start.current.x;
    const dy = event.clientY - start.current.y;
    const quickTap = Math.abs(dx) < 6 && Math.abs(dy) < 6 && Date.now() - start.current.time < 300;
    start.current = null;
    if (quickTap && current) {
      navigate(`/pet/${current._id}`);
      return;
    }
    if (dx > SWIPE_DISTANCE) swipe('right');
    else if (dx < -SWIPE_DISTANCE) swipe('left');
    else setDrag({ x: 0, y: 0, active: false });
  };

  const stack = pets.slice(index, index + 3);
  const done = !loading && !error && !current;

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      <Navbar hideSearch />

      <main className="mx-auto flex min-h-0 w-full max-w-md flex-1 flex-col px-4 pb-3 pt-2" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
        <div className="flex items-center justify-between gap-2">
          <BackButton />
          {savedCount > 0 && (
            <Link to="/profile?tab=saved" className="badge bg-accent-50 px-3 py-1 text-accent-700">
              <Heart size={13} fill="currentColor" /> {savedCount} saved
            </Link>
          )}
        </div>

        {/* Category */}
        <div className="-mx-4 mt-1 flex gap-1.5 overflow-x-auto px-4 pb-2">
          {CATEGORIES.map((option) => (
            <button key={option.label} type="button" onClick={() => setCategory(option.value)} aria-pressed={category === option.value}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                category === option.value ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600'
              }`}>
              {option.label}
            </button>
          ))}
        </div>

        {showLoginHint && !user && (
          <div className="alert-info mb-2 items-center justify-between">
            <span>Log in to keep the pets you like.</span>
            <Link to="/login" state={{ from: '/swipe' }} className="btn-primary btn-sm">Log in</Link>
          </div>
        )}

        {/* Card stack */}
        <div className="relative min-h-0 flex-1">
          {loading && <div className="absolute inset-0 animate-pulse rounded-3xl bg-gray-200" />}

          {error && (
            <div className="card absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <p className="text-sm text-red-600">{error}</p>
                <button type="button" onClick={() => loadPage(1, true)} className="btn-outline mt-4">Try again</button>
              </div>
            </div>
          )}

          {done && (
            <div className="card absolute inset-0 grid place-items-center p-6 text-center">
              <div>
                <p className="text-5xl">🐾</p>
                <h2 className="mt-3 text-lg font-bold">You've seen every pet{category ? ' here' : ''}!</h2>
                <p className="mt-1 text-sm text-gray-500">New pets are added every day. Check back soon.</p>
                <div className="mt-5 flex flex-col gap-2">
                  {user && savedCount > 0 && <Link to="/profile?tab=saved" className="btn-accent">See my {savedCount} saved pets</Link>}
                  {index > 0 && <button type="button" onClick={() => setIndex(0)} className="btn-outline">Start again</button>}
                  <Link to="/" className="btn-ghost">Browse as a list</Link>
                </div>
              </div>
            </div>
          )}

          {!loading && stack.map((pet, depth) => (
            <SwipeCard key={pet._id} pet={pet} depth={depth} drag={depth === 0 ? drag : { x: 0, y: 0 }} leaving={depth === 0 ? leaving : null} />
          )).reverse()}

          {/* Drag surface over the top card */}
          {!loading && current && (
            <div
              role="button"
              tabIndex={0}
              aria-label={`${current.title}, ${formatPrice(current.price)}. Swipe right to save, left to skip, or press Enter for details.`}
              className="absolute inset-0 z-20 cursor-grab touch-none rounded-3xl active:cursor-grabbing"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => { start.current = null; setDrag({ x: 0, y: 0, active: false }); }}
            />
          )}
        </div>

        {/* Buttons (also for anyone who can't swipe) */}
        <div className="mt-4 flex items-center justify-center gap-4">
          <button type="button" onClick={undo} disabled={index === 0 || Boolean(leaving)} aria-label="Undo"
            className="grid h-11 w-11 place-items-center rounded-full bg-white text-amber-500 shadow-soft transition hover:scale-105 disabled:opacity-40">
            <RotateCcw size={18} />
          </button>
          <button type="button" onClick={() => swipe('left')} disabled={!current || Boolean(leaving)} aria-label="Skip"
            className="grid h-16 w-16 place-items-center rounded-full bg-white text-red-500 shadow-lift transition hover:scale-105 active:scale-95 disabled:opacity-40">
            <X size={30} strokeWidth={2.5} />
          </button>
          <button type="button" onClick={() => swipe('right')} disabled={!current || Boolean(leaving)} aria-label="Save"
            className="relative grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-accent-400 to-accent-600 text-white shadow-lift transition hover:scale-105 active:scale-95 disabled:opacity-40">
            <Heart size={28} fill="currentColor" />
            <HeartBurst burstKey={burst} color="text-accent-500" />
          </button>
          <button type="button" onClick={() => current && navigate(`/pet/${current._id}`)} disabled={!current} aria-label="Details"
            className="grid h-11 w-11 place-items-center rounded-full bg-white text-brand-600 shadow-soft transition hover:scale-105 disabled:opacity-40">
            <Info size={18} />
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] text-gray-400">Swipe right to save · left to skip · tap for details</p>
      </main>
    </div>
  );
}
