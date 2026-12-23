import { useContext, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { Link, useLocation as useRouterLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { BadgeCheck, Bird, Cat, Dog, Fish, Layers, MapPin, MessageCircle, PawPrint, Search, ShieldCheck, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import SearchField from '../components/SearchField';
import PetCard, { PetCardSkeleton } from '../components/PetCard';
import { errorMessage, formatPrice } from '../lib/format';

const HERO_IMAGE =
  'https://images.unsplash.com/photo-1450778869180-41d0601e046e?auto=format&fit=crop&w=1400&q=75';

const PAGE_SIZE = 24;

const CATEGORY_CHIPS = [
  { value: '', label: 'All pets', icon: PawPrint },
  { value: 'Dog', label: 'Dogs', icon: Dog },
  { value: 'Cat', label: 'Cats', icon: Cat },
  { value: 'Bird', label: 'Birds', icon: Bird },
  { value: 'Fish', label: 'Fish', icon: Fish },
  { value: 'Other', label: 'Others', icon: Sparkles }
];

const SORT_OPTIONS = [
  { value: '', label: 'Newest' },
  { value: 'price_asc', label: 'Lowest price' },
  { value: 'price_desc', label: 'Highest price' },
  { value: 'age_asc', label: 'Youngest' }
];

// Age presets map to minAge / maxAge (in years).
const AGE_OPTIONS = [
  { value: '', label: 'Any age', min: '', max: '' },
  { value: 'baby', label: 'Under 6 months', min: '', max: '0.5' },
  { value: 'young', label: '6–12 months', min: '0.5', max: '1' },
  { value: 'adult', label: '1–5 years', min: '1', max: '5' },
  { value: 'senior', label: '5+ years', min: '5', max: '' }
];


const FILTER_KEYS = ['category', 'search', 'location', 'minPrice', 'maxPrice', 'age', 'gender', 'vaccinated', 'sort'];

const GENDER_FILTERS = [
  { value: '', label: 'Any' },
  { value: 'MALE', label: '♂ Male' },
  { value: 'FEMALE', label: '♀ Female' }
];

export default function Home() {
  const [pets, setPets] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [savedPetIds, setSavedPetIds] = useState(new Set());
  const [wishlistBusyIds, setWishlistBusyIds] = useState(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = Object.fromEntries(FILTER_KEYS.map((key) => [key, searchParams.get(key) || '']));
  const filterKey = FILTER_KEYS.map((key) => filters[key]).join('|');

  const [search, setSearch] = useState(filters.search);
  const [location, setLocation] = useState(filters.location);
  const [minPrice, setMinPrice] = useState(filters.minPrice);
  const [maxPrice, setMaxPrice] = useState(filters.maxPrice);

  const { user } = useContext(AuthContext);
  const toast = useToast();
  const navigate = useNavigate();
  const routeLocation = useRouterLocation();
  const requestId = useRef(0);

  useEffect(() => {
    setSearch(filters.search);
    setLocation(filters.location);
    setMinPrice(filters.minPrice);
    setMaxPrice(filters.maxPrice);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  const buildParams = (pageNumber) => {
    const age = AGE_OPTIONS.find((option) => option.value === filters.age) || AGE_OPTIONS[0];
    return {
      category: filters.category,
      search: filters.search.trim(),
      location: filters.location.trim(),
      minPrice: filters.minPrice,
      maxPrice: filters.maxPrice,
      minAge: age.min,
      maxAge: age.max,
      gender: filters.gender,
      vaccinated: filters.vaccinated,
      sort: filters.sort,
      page: pageNumber,
      limit: PAGE_SIZE
    };
  };

  const fetchPage = async (pageNumber) => {
    const id = ++requestId.current;
    if (pageNumber === 1) { setIsLoading(true); setLoadError(''); } else { setIsLoadingMore(true); }

    try {
      const { data } = await axios.get('/api/pets', { params: buildParams(pageNumber) });
      if (id !== requestId.current) return; // a newer search replaced this one
      setPets((current) => {
        const merged = pageNumber === 1 ? data.items : [...current, ...data.items];
        return Array.from(new Map(merged.map((pet) => [String(pet._id), pet])).values());
      });
      setTotal(data.total);
      setPage(data.page);
      setHasMore(data.hasMore);
    } catch (err) {
      if (id !== requestId.current) return;
      if (pageNumber === 1) {
        setPets([]);
        setLoadError(errorMessage(err, 'Unable to load pet listings. Please try again.'));
      } else {
        toast(errorMessage(err, 'Unable to load more pets.'), 'error');
      }
    } finally {
      if (id === requestId.current) { setIsLoading(false); setIsLoadingMore(false); }
    }
  };

  useEffect(() => {
    fetchPage(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey]);

  useEffect(() => {
    if (!user) {
      setSavedPetIds(new Set());
      return undefined;
    }
    let active = true;
    axios.get('/api/wishlist')
      .then((res) => { if (active) setSavedPetIds(new Set(res.data.map((pet) => String(pet._id)))); })
      .catch(() => {});
    return () => { active = false; };
  }, [user]);

  const toggleWishlist = async (event, petId) => {
    event.preventDefault();
    event.stopPropagation();
    if (!user) {
      navigate('/login', { state: { from: `${routeLocation.pathname}${routeLocation.search}` } });
      return;
    }

    setWishlistBusyIds((current) => new Set(current).add(petId));
    try {
      if (savedPetIds.has(petId)) {
        await axios.delete(`/api/wishlist/${petId}`);
        setSavedPetIds((current) => { const next = new Set(current); next.delete(petId); return next; });
        toast('Removed from saved pets');
      } else {
        await axios.put(`/api/wishlist/${petId}`);
        setSavedPetIds((current) => new Set(current).add(petId));
        toast('Saved! Find it in your account.', 'success');
      }
    } catch (err) {
      if (err.response?.status !== 401) toast(errorMessage(err, 'Unable to update your saved pets.'), 'error');
    } finally {
      setWishlistBusyIds((current) => { const next = new Set(current); next.delete(petId); return next; });
    }
  };

  const updateParams = (changes) => {
    const params = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) params.set(key, value);
      else params.delete(key);
    });
    setSearchParams(params);
  };

  const onHeroSubmit = (event) => {
    event.preventDefault();
    updateParams({ search: search.trim(), location: location.trim() });
    document.getElementById('listings')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const applyPrice = (event) => {
    event.preventDefault();
    let low = minPrice.replace(/\D/g, '');
    let high = maxPrice.replace(/\D/g, '');
    if (low && high && Number(low) > Number(high)) [low, high] = [high, low];
    updateParams({ minPrice: low, maxPrice: high });
  };

  const clearAll = () => setSearchParams(new URLSearchParams());

  // Small removable chips for each active filter.
  const activeChips = [
    filters.search && { key: 'search', label: `“${filters.search}”` },
    filters.location && { key: 'location', label: `In ${filters.location}` },
    (filters.minPrice || filters.maxPrice) && {
      key: 'price',
      label: filters.minPrice && filters.maxPrice
        ? `${formatPrice(filters.minPrice)} – ${formatPrice(filters.maxPrice)}`
        : filters.minPrice ? `From ${formatPrice(filters.minPrice)}` : `Up to ${formatPrice(filters.maxPrice)}`
    },
    filters.age && { key: 'age', label: AGE_OPTIONS.find((option) => option.value === filters.age)?.label },
    filters.gender && { key: 'gender', label: GENDER_FILTERS.find((option) => option.value === filters.gender)?.label },
    filters.vaccinated && { key: 'vaccinated', label: '✓ Vaccinated' }
  ].filter(Boolean);

  const removeChip = (key) => {
    if (key === 'price') updateParams({ minPrice: '', maxPrice: '' });
    else updateParams({ [key]: '' });
  };

  const hasFilters = FILTER_KEYS.some((key) => key !== 'sort' && filters[key]);
  const advancedCount = [filters.minPrice || filters.maxPrice, filters.age, filters.gender, filters.vaccinated].filter(Boolean).length;
  const heading = filters.search
    ? `Results for “${filters.search}”`
    : filters.category
      ? `${CATEGORY_CHIPS.find((chip) => chip.value === filters.category)?.label || filters.category} for you`
      : 'Fresh listings';

  return (
    <div className="min-h-screen">
      <Navbar hideSearch />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <img src={HERO_IMAGE} alt="" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-brand-900/90 via-brand-800/75 to-brand-700/30" />
        <div className="container-page relative py-7 sm:py-24">
          <div className="max-w-2xl text-white">
            <span className="badge hidden bg-white/15 text-white backdrop-blur sm:inline-flex">
              <PawPrint size={14} /> Every ad is checked by our team
            </span>
            <h1 className="text-[1.75rem] font-extrabold sm:mt-4 leading-tight tracking-tight sm:text-5xl">
              Find your new <span className="text-accent-200">best friend</span>
            </h1>
            <p className="mt-3 hidden max-w-lg text-base text-white/80 sm:mt-4 sm:block sm:text-lg">
              Puppies, kittens, birds and more from caring owners near you.
            </p>

            <form onSubmit={onHeroSubmit} role="search"
              className="mt-6 overflow-hidden rounded-2xl bg-white shadow-lift ring-white/40 transition focus-within:ring-4 sm:mt-8 sm:flex sm:items-center sm:p-2">
              {/* Phones: two slim rows with the search button inside the first. Larger screens: one row. */}
              <SearchField
                value={search}
                onChange={setSearch}
                label="What are you looking for?"
                placeholder="Breed or pet, e.g. Labrador"
                className="sm:flex-1"
                inputClassName="py-3.5 pr-14 text-base sm:py-3 sm:pr-10 sm:text-sm"
                rightSlot={
                  <button type="submit" aria-label="Search"
                    className="absolute right-1.5 grid h-10 w-10 place-items-center rounded-xl bg-accent-500 text-white shadow-sm transition hover:bg-accent-600 sm:hidden">
                    <Search size={19} />
                  </button>
                }
              />
              <SearchField
                value={location}
                onChange={setLocation}
                icon={MapPin}
                label="City"
                placeholder="City (optional)"
                className="border-t border-gray-100 bg-gray-50/70 sm:w-48 sm:border-l sm:border-t-0 sm:bg-transparent"
                inputClassName="py-2.5 pr-10 text-sm sm:py-3"
              />
              <button type="submit" className="btn-accent hidden px-6 py-3 sm:inline-flex">Search</button>
            </form>

            <Link to="/swipe" className="mt-4 inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/25">
              <Layers size={16} /> Try Swipe mode <span className="hidden sm:inline">: browse pets like cards</span> →
            </Link>
          </div>
        </div>
      </section>

      {/* Trust strip: tap to learn more */}
      <div className="hidden border-b border-gray-200/70 bg-white sm:block">
        <div className="container-page grid grid-cols-3 gap-2 py-3 text-center text-[11px] font-semibold text-gray-600 sm:text-sm">
          <Link to="/help?tab=selling" className="flex flex-col items-center gap-1 rounded-lg py-1 hover:text-brand-700 sm:flex-row sm:justify-center sm:gap-2"><ShieldCheck size={18} className="text-brand-600" /> Every ad reviewed</Link>
          <Link to="/help?tab=buying" className="flex flex-col items-center gap-1 rounded-lg py-1 hover:text-brand-700 sm:flex-row sm:justify-center sm:gap-2"><MessageCircle size={18} className="text-brand-600" /> Chat before buying</Link>
          <Link to="/help?tab=safety" className="flex flex-col items-center gap-1 rounded-lg py-1 hover:text-brand-700 sm:flex-row sm:justify-center sm:gap-2"><BadgeCheck size={18} className="text-brand-600" /> Secure payments</Link>
        </div>
      </div>

      <main id="listings" className="container-page scroll-mt-20 py-6 sm:py-10">
        {/* Category chips */}
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2 sm:mx-0 sm:flex-wrap sm:px-0">
          {CATEGORY_CHIPS.map(({ value, label, icon: Icon }) => {
            const active = filters.category === value;
            return (
              <button key={label} type="button" onClick={() => updateParams({ category: value })} aria-pressed={active}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  active ? 'border-brand-600 bg-brand-600 text-white shadow-sm' : 'border-gray-200 bg-white text-gray-700 hover:border-brand-300 hover:text-brand-700'
                }`}>
                <Icon size={16} /> {label}
              </button>
            );
          })}
        </div>

        {/* Heading + sort + filter toggle */}
        <div className="mb-4 mt-5 flex items-end justify-between gap-3 sm:mt-8">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight sm:text-2xl">{heading}</h2>
            {!isLoading && !loadError && (
              <p className="mt-1 text-sm text-gray-500">{total} {total === 1 ? 'pet' : 'pets'} found</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link to="/swipe" className="btn-outline btn-sm hidden shrink-0 py-2 text-accent-700 sm:inline-flex" title="Swipe mode">
              <Layers size={15} /> Swipe
            </Link>
            <button type="button" onClick={() => setShowFilters((open) => !open)} aria-expanded={showFilters}
              className={`btn-outline btn-sm shrink-0 py-2 ${showFilters || advancedCount ? 'border-brand-400 text-brand-700' : ''}`}>
              <SlidersHorizontal size={15} /> <span className="sm:hidden">Filter & sort</span><span className="hidden sm:inline">Filters</span>{advancedCount > 0 && <span className="rounded-full bg-brand-600 px-1.5 text-[10px] text-white">{advancedCount}</span>}
            </button>
            <label className="sr-only" htmlFor="sort">Sort by</label>
            <select id="sort" value={filters.sort} onChange={(e) => updateParams({ sort: e.target.value })}
              className="hidden rounded-lg border border-gray-300 bg-white py-2 pl-3 pr-8 text-xs font-semibold text-ink outline-none focus:border-brand-500 focus:ring-4 focus:ring-brand-100 sm:block">
              {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </div>
        </div>

        {/* Filter panel */}
        {showFilters && (
          <div className="card mb-5 grid gap-5 p-5 md:grid-cols-2">
            <div className="sm:hidden">
              <p className="label">Sort by</p>
              <div className="flex flex-wrap gap-1.5">
                {SORT_OPTIONS.map((option) => {
                  const active = filters.sort === option.value;
                  return (
                    <button key={option.value || 'newest'} type="button" onClick={() => updateParams({ sort: option.value })} aria-pressed={active}
                      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${active ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600'}`}>
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <form onSubmit={applyPrice}>
              <p className="label">Price (₹)</p>
              <div className="flex items-center gap-2">
                <input inputMode="numeric" value={minPrice} onChange={(e) => setMinPrice(e.target.value.replace(/\D/g, ''))} placeholder="Min" aria-label="Minimum price" className="input" />
                <span className="text-gray-400">–</span>
                <input inputMode="numeric" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value.replace(/\D/g, ''))} placeholder="Max" aria-label="Maximum price" className="input" />
                <button type="submit" className="btn-primary">Apply</button>
              </div>
            </form>
            <div>
              <p className="label">Age</p>
              <div className="flex flex-wrap gap-1.5">
                {AGE_OPTIONS.map((option) => (
                  <button key={option.value || 'any'} type="button" onClick={() => updateParams({ age: option.value })} aria-pressed={filters.age === option.value}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      filters.age === option.value ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-brand-300'
                    }`}>
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <p className="label">Gender</p>
              <div className="flex flex-wrap gap-1.5">
                {GENDER_FILTERS.map((option) => {
                  const active = filters.gender === option.value;
                  return (
                    <button key={option.value || 'any'} type="button" onClick={() => updateParams({ gender: option.value })} aria-pressed={active}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                      active ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-brand-300'
                    }`}>
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <p className="label">Health</p>
              <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-gray-700">
                <input type="checkbox" checked={filters.vaccinated === 'YES'} onChange={(e) => updateParams({ vaccinated: e.target.checked ? 'YES' : '' })}
                  className="h-5 w-5 rounded border-gray-300 accent-brand-600" />
                Fully vaccinated only
              </label>
            </div>
          </div>
        )}

        {/* Active filter chips */}
        {activeChips.length > 0 && (
          <div className="mb-5 flex flex-wrap items-center gap-2">
            {activeChips.map((chip) => (
              <button key={chip.key} type="button" onClick={() => removeChip(chip.key)}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 hover:bg-brand-100">
                {chip.label} <X size={12} />
              </button>
            ))}
            <button type="button" onClick={clearAll} className="text-xs font-semibold text-gray-500 hover:text-ink">Clear all</button>
          </div>
        )}

        {isLoading ? (
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => <PetCardSkeleton key={i} />)}
          </div>
        ) : loadError ? (
          <div className="card p-10 text-center">
            <p role="alert" className="text-sm text-red-600">{loadError}</p>
            <button type="button" onClick={() => fetchPage(1)} className="btn-outline mt-4">Try again</button>
          </div>
        ) : pets.length === 0 ? (
          <div className="card p-12 text-center">
            <p className="text-5xl">🐶</p>
            <h3 className="mt-3 text-lg font-bold">No pets found</h3>
            <p className="mt-1 text-sm text-gray-500">
              {hasFilters ? 'Try a different search or clear the filters.' : 'Be the first to post a pet!'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              {hasFilters && <button type="button" onClick={clearAll} className="btn-outline">Clear filters</button>}
              <Link to="/sell" className="btn-primary">Post a pet</Link>
            </div>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {pets.map((pet) => (
                <PetCard
                  key={pet._id}
                  pet={pet}
                  saved={savedPetIds.has(String(pet._id))}
                  busy={wishlistBusyIds.has(String(pet._id))}
                  onToggleSave={toggleWishlist}
                />
              ))}
            </div>
            <div className="mt-8 flex flex-col items-center gap-2">
              <p className="hidden text-xs text-gray-400 sm:block">Showing {pets.length} of {total}</p>
              {!hasMore && (
                <Link to="/help" className="hidden text-sm font-semibold text-brand-700 hover:underline sm:inline">New here? See how buying works →</Link>
              )}
              {hasMore && (
                <button type="button" disabled={isLoadingMore} onClick={() => fetchPage(page + 1)} className="btn-outline px-8">
                  {isLoadingMore ? 'Loading...' : 'Load more pets'}
                </button>
              )}
            </div>
          </>
        )}

      </main>

      <Footer />
    </div>
  );
}
