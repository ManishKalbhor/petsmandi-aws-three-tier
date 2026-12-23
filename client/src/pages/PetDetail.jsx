import { useContext, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import axios from 'axios';
import {
  CalendarDays, ChevronLeft, ChevronRight, Heart, MapPin, MessageCircle, Pencil,
  Phone, ShieldCheck, Share2, ShoppingBag, Tag, Trash2
} from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import BackButton from '../components/BackButton';
import { StatusPill } from '../components/PetCard';
import Stars from '../components/Stars';
import HeartBurst from '../components/HeartBurst';
import { prefersReducedMotion } from '../lib/motion';
import { PLACEHOLDER_IMAGE, categoryPlural, errorMessage, formatAge, formatPrice, isSold, timeAgo } from '../lib/format';
import { HEALTH_FLAGS, INCLUDES, TRAITS, VACCINATION, genderOf, labelOf } from '../lib/petOptions';

const ORDER_LABELS = {
  PENDING_PAYMENT: 'Waiting for the seller to accept',
  AWAITING_SELLER_CONFIRMATION: 'Payment verified · waiting for the seller',
  SELLER_CONFIRMED: 'Seller confirmed · confirm when you receive the pet',
  CONFIRMED: 'Payment confirmed',
  COMPLETED: 'Order completed'
};

function orderLabel(order) {
  if (order.status === 'APPROVED' && order.paymentStatus !== 'PAYMENT_CONFIRMED') return 'Accepted · complete your payment';
  if (order.paymentStatus === 'PAYMENT_NOT_VERIFIED') return 'Payment needs review · contact support';
  return ORDER_LABELS[order.orderStatus] || 'Request sent';
}

export default function PetDetail() {
  const { id } = useParams();
  const [pet, setPet] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [activeImage, setActiveImage] = useState(0);
  const [showPhone, setShowPhone] = useState(false);
  const [order, setOrder] = useState(null);
  const [wishlisted, setWishlisted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ratings, setRatings] = useState({ average: 0, count: 0, items: [] });
  const touchStartX = useRef(null);
  const [burst, setBurst] = useState(0);
  const [tiltOffset, setTiltOffset] = useState({ x: 0, y: 0 });

  // Tilt your phone and the photo shifts slightly, like looking through a window.
  // Android only (iPhones require a permission prompt for motion sensors).
  useEffect(() => {
    const supported = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window
      && typeof window.DeviceOrientationEvent.requestPermission !== 'function';
    if (!supported || prefersReducedMotion()) return undefined;
    let frame = 0;
    const onOrient = (event) => {
      if (event.gamma === null || event.beta === null) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const x = Math.max(-1, Math.min(1, event.gamma / 30));
        const y = Math.max(-1, Math.min(1, (event.beta - 45) / 30));
        setTiltOffset({ x: x * 10, y: y * 8 });
      });
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => { cancelAnimationFrame(frame); window.removeEventListener('deviceorientation', onOrient); };
  }, []);
  const [detailTab, setDetailTab] = useState('about');
  const [showMore, setShowMore] = useState(false);
  const { user } = useContext(AuthContext);
  const toast = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const controller = new AbortController();
    setPet(null);
    setLoadError('');
    setIsLoading(true);
    setActiveImage(0);
    setShowPhone(false);
    setDetailTab('about');
    setShowMore(false);

    axios.get(`/api/pets/${id}`, { signal: controller.signal })
      .then((res) => setPet(res.data))
      .catch((err) => {
        if (axios.isCancel(err)) return;
        setLoadError(errorMessage(err, 'Unable to load this pet listing. Please try again.'));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });

    return () => controller.abort();
  }, [id, user]);

  useEffect(() => {
    const sellerId = pet?.owner?._id;
    if (!sellerId) return;
    axios.get(`/api/reviews/seller/${sellerId}`).then((res) => setRatings(res.data)).catch(() => {});
  }, [pet?.owner?._id]);

  useEffect(() => {
    if (!user || !pet?._id) return;
    axios.get(`/api/purchase-requests/for-listing/${pet._id}`).then((res) => setOrder(res.data)).catch(() => setOrder(null));
    axios.get(`/api/wishlist/${pet._id}`).then((res) => setWishlisted(res.data.saved)).catch(() => setWishlisted(false));
  }, [user, pet?._id]);

  const requireLogin = () => {
    navigate('/login', { state: { from: `/pet/${id}` } });
  };

  const toggleWishlist = async () => {
    if (!user) return requireLogin();
    try {
      const response = wishlisted
        ? await axios.delete(`/api/wishlist/${pet._id}`)
        : await axios.put(`/api/wishlist/${pet._id}`);
      if (response.data.saved) setBurst((n) => n + 1);
      setWishlisted(response.data.saved);
      toast(response.data.saved ? 'Saved to your account' : 'Removed from saved pets', response.data.saved ? 'success' : 'info');
    } catch (err) {
      if (err.response?.status !== 401) toast(errorMessage(err, 'Unable to update saved pets.'), 'error');
    }
  };

  const requestToBuy = async () => {
    if (!user) return requireLogin();
    setBusy(true);
    try {
      await axios.post('/api/purchase-requests', { petId: pet._id, amount: pet.price });
      toast('Request sent! The seller will be notified.', 'success');
      navigate('/profile');
    } catch (err) {
      if (err.response?.status !== 401) toast(errorMessage(err, 'Unable to send purchase request.'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const deleteListing = async () => {
    if (!window.confirm('Delete this ad? This cannot be undone.')) return;
    setBusy(true);
    try {
      await axios.delete(`/api/pets/${pet._id}`);
      toast('Your ad was deleted.', 'success');
      navigate('/profile?tab=ads');
    } catch (err) {
      toast(errorMessage(err, 'Unable to delete this ad.'), 'error');
      setBusy(false);
    }
  };

  const sharePet = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: pet.title, text: `${pet.title} for ${formatPrice(pet.price)} on PetsMandi`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      toast('Link copied to clipboard', 'success');
    } catch (error) {
      if (error.name !== 'AbortError') toast('Unable to copy the link automatically.', 'error');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <div className="container-page grid gap-8 py-8 lg:grid-cols-3">
          <div className="aspect-[4/3] animate-pulse rounded-3xl bg-gray-100 lg:col-span-2" />
          <div className="h-80 animate-pulse rounded-3xl bg-gray-100" />
        </div>
      </div>
    );
  }

  if (loadError || !pet) {
    return (
      <div className="min-h-screen">
        <Navbar />
        <main className="container-page py-24 text-center">
          <p className="text-5xl">🐾</p>
          <h1 className="mt-3 text-xl font-bold">Listing unavailable</h1>
          <p className="mt-1 text-gray-500">{loadError || 'This pet listing could not be found.'}</p>
          <Link to="/" className="btn-primary mt-6">Browse pets</Link>
        </main>
      </div>
    );
  }

  const images = pet.images?.length ? pet.images : [PLACEHOLDER_IMAGE];
  const isOwner = Boolean(user && String(pet.owner?._id) === String(user.id));
  const unavailable = isSold(pet) || pet.status === 'RESERVED';
  const isOrderBuyer = order && String(order.buyer) === String(user?.id);
  const live = !pet.moderationStatus || pet.moderationStatus === 'APPROVED';
  const memberSince = pet.owner?.createdAt
    ? new Date(pet.owner.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : null;

  const gender = genderOf(pet.gender);
  const facts = [
    { label: 'Breed', value: pet.breed, icon: Tag },
    { label: 'Age', value: formatAge(pet.age), icon: CalendarDays },
    gender && pet.gender !== 'UNKNOWN'
      ? { label: 'Gender', value: `${gender.symbol} ${gender.label}`.trim(), icon: Heart }
      : { label: 'Category', value: pet.category, icon: ShieldCheck },
    { label: 'Location', value: pet.location, icon: MapPin }
  ];
  if (pet.color) facts.splice(3, 0, { label: 'Colour', value: pet.color, icon: Tag });

  // Health: vaccination + every flag, shown as clear yes / no rows.
  const hasDetails = (pet.vaccinated && pet.vaccinated !== 'UNKNOWN') || HEALTH_FLAGS.some((flag) => pet.health?.[flag.key]);
  const lastFactSpans = facts.length % 2 === 1;
  const traits = TRAITS.filter((trait) => pet.traits?.includes(trait.value));
  const confirmedHealth = HEALTH_FLAGS.filter((flag) => pet.health?.[flag.key]);
  // Short "at a glance" facts shown right under the price.
  const highlights = [
    pet.vaccinated === 'YES' && { text: '✓ Vaccinated', tone: 'bg-emerald-50 text-emerald-700' },
    pet.vaccinated === 'PARTIAL' && { text: 'Partly vaccinated', tone: 'bg-amber-50 text-amber-700' },
    ['MALE', 'FEMALE', 'MIXED'].includes(pet.gender) && { text: `${gender.symbol} ${gender.label}`, tone: 'bg-gray-100 text-gray-700' },
    { text: formatAge(pet.age), tone: 'bg-gray-100 text-gray-700' },
    pet.health?.papers && { text: '📜 Papers', tone: 'bg-gray-100 text-gray-700' },
    traits[0] && { text: `${traits[0].emoji} ${traits[0].label}`, tone: 'bg-cream text-gray-700' }
  ].filter(Boolean);
  const highlightRow = (
    <div className="mt-3 flex flex-wrap gap-1.5">
      {highlights.map((item) => <span key={item.text} className={`badge px-2.5 py-1 ${item.tone}`}>{item.text}</span>)}
    </div>
  );
  const extras = INCLUDES.filter((item) => pet.includes?.includes(item.value));

  const step = (delta) => setActiveImage((current) => (current + delta + images.length) % images.length);

  // Swipe left/right on the photo (phones).
  const onTouchStart = (event) => { touchStartX.current = event.touches[0].clientX; };
  const onTouchEnd = (event) => {
    if (touchStartX.current === null || images.length < 2) return;
    const delta = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(delta) > 40) step(delta < 0 ? 1 : -1);
    touchStartX.current = null;
  };

  const chatWithOwner = () => (user ? navigate(`/chat/${pet._id}/${pet.owner._id}`) : requireLogin());
  // Buyers on phones get a fixed action bar at the bottom instead of the sidebar card.
  const showBuyerBar = !isOwner && live && !isSold(pet);

  const shareAndSave = (
    <div className="flex shrink-0 gap-1">
      <button type="button" onClick={sharePet} aria-label="Share this listing" className="grid h-10 w-10 place-items-center rounded-xl text-gray-600 hover:bg-gray-100">
        <Share2 size={19} />
      </button>
      {!isOwner && (
        <button type="button" onClick={toggleWishlist} aria-pressed={wishlisted} aria-label={wishlisted ? 'Remove from saved' : 'Save this pet'}
          className={`relative grid h-10 w-10 place-items-center rounded-xl hover:bg-gray-100 ${wishlisted ? 'text-accent-500' : 'text-gray-600'}`}>
          <Heart key={wishlisted ? 'on' : 'off'} size={19} fill={wishlisted ? 'currentColor' : 'none'} className={wishlisted ? 'animate-heart-pop' : ''} />
          <HeartBurst burstKey={burst} />
        </button>
      )}
    </div>
  );

  return (
    <div className="min-h-screen">
      <Navbar />

      <div className="container-page flex items-center gap-3 py-3 text-sm text-gray-500 sm:py-4">
        <BackButton />
        <span className="hidden h-4 w-px bg-gray-300 sm:block" />
        <div className="hidden min-w-0 items-center gap-1 sm:flex">
        <Link to="/" className="hover:text-ink">Home</Link>
        <ChevronRight size={14} />
        <Link to={`/?category=${pet.category}`} className="hover:text-ink">{categoryPlural(pet.category)}</Link>
        <ChevronRight size={14} />
        <span className="truncate font-medium text-ink">{pet.title}</span>
        </div>
      </div>

      {!live && (
        <div className="container-page pb-4">
          {pet.moderationStatus === 'PENDING' ? (
            <p className="alert-info">This ad is being reviewed and isn't visible to buyers yet.{user?.role === 'ADMIN' && <Link to="/admin" className="ml-1 font-semibold underline">Review it</Link>}</p>
          ) : (
            <p className="alert-error"><span><b>Not approved:</b> {pet.rejectionReason || 'This ad did not pass review.'}{isOwner && <> Edit the ad to fix it and resubmit.</>}</span></p>
          )}
        </div>
      )}

      <main className="container-page grid gap-5 pb-8 sm:gap-8 lg:grid-cols-3">
        {/* Gallery + details */}
        <div className="space-y-5 sm:space-y-6 lg:col-span-2">
          <div className="space-y-3">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-gray-900 sm:rounded-3xl" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
              <img src={images[activeImage]} alt={pet.title} className="h-full w-full object-contain transition-transform duration-300 ease-out"
                style={tiltOffset.x || tiltOffset.y ? { transform: `scale(1.06) translate(${tiltOffset.x}px, ${tiltOffset.y}px)` } : undefined} />
              <StatusPill pet={pet} className="absolute left-3 top-3 px-3 py-1 text-sm sm:left-4 sm:top-4" />
              {images.length > 1 && (
                <>
                  <button type="button" onClick={() => step(-1)} aria-label="Previous photo" className="absolute left-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow hover:bg-white sm:left-3 sm:h-10 sm:w-10">
                    <ChevronLeft size={20} />
                  </button>
                  <button type="button" onClick={() => step(1)} aria-label="Next photo" className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow hover:bg-white sm:right-3 sm:h-10 sm:w-10">
                    <ChevronRight size={20} />
                  </button>
                  <span className="badge absolute bottom-3 right-3 bg-black/60 text-white">{activeImage + 1} / {images.length}</span>
                </>
              )}
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((src, index) => (
                  <button key={src} type="button" onClick={() => setActiveImage(index)} aria-label={`Show photo ${index + 1}`}
                    className={`h-16 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition sm:h-20 sm:w-24 ${index === activeImage ? 'border-brand-500' : 'border-transparent opacity-70 hover:opacity-100'}`}>
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Price + title right under the photo on phones */}
          <section className="lg:hidden">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-3xl font-extrabold">{formatPrice(pet.price)}</p>
                <h1 className="mt-1 text-lg font-semibold leading-snug text-gray-800">{pet.title}</h1>
              </div>
              {shareAndSave}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-500">
              <span className="flex items-center gap-1"><MapPin size={13} /> {pet.location}</span>
              <span>Posted {timeAgo(pet.createdAt)}</span>
            </div>
            {highlightRow}
            {isOrderBuyer && (
              <Link to="/profile" className="alert-success mt-4 flex-col !items-start">
                <span className="font-semibold">{orderLabel(order)}</span>
                <span className="text-xs underline">View your order</span>
              </Link>
            )}
          </section>

          <section className="card overflow-hidden">
            {ratings.count > 0 && (
              <div role="tablist" className="flex border-b border-gray-100">
                {[['about', 'About this pet'], ['reviews', `Seller reviews (${ratings.count})`]].map(([key, label]) => (
                  <button key={key} type="button" role="tab" aria-selected={detailTab === key} onClick={() => setDetailTab(key)}
                    className={`flex-1 border-b-2 px-3 py-3.5 text-sm font-semibold transition ${detailTab === key ? 'border-brand-600 text-brand-700' : 'border-transparent text-gray-500 hover:text-ink'}`}>
                    {label}
                  </button>
                ))}
              </div>
            )}

            {(detailTab === 'about' || ratings.count === 0) ? (
              <div className="p-5 sm:p-6">
                {ratings.count === 0 && <h2 className="mb-4 text-lg font-bold">About this pet</h2>}
                <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                  {facts.map(({ label, value, icon: Icon }, index) => (
                    <div key={label} className={`min-w-0 rounded-2xl bg-cream p-3.5 sm:p-4 ${lastFactSpans && index === facts.length - 1 ? 'col-span-2 sm:col-span-1' : ''}`}>
                      <Icon size={18} className="text-brand-600" />
                      <dt className="mt-2 text-xs text-gray-500">{label}</dt>
                      <dd className="break-words font-semibold leading-snug">{value}</dd>
                    </div>
                  ))}
                </dl>
                <h3 className="mt-6 font-bold">Description</h3>
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-gray-700">{pet.description}</p>


                {/* Extra details: always shown on larger screens, folded on phones */}
                {(hasDetails || traits.length > 0 || extras.length > 0) && (
                  <>
                    <button type="button" onClick={() => setShowMore((open) => !open)} aria-expanded={showMore}
                      className="mt-5 flex w-full items-center justify-between rounded-xl bg-cream px-4 py-3 text-sm font-semibold text-ink sm:hidden">
                      {showMore ? 'Hide details' : 'More details: health, personality, extras'}
                      <ChevronRight size={18} className={`transition-transform ${showMore ? '-rotate-90' : 'rotate-90'}`} />
                    </button>
                    <div className={showMore ? 'block' : 'hidden sm:block'}>
                {hasDetails && (
                  <>
                    <h3 className="mt-6 font-bold">Health</h3>
                    <ul className="mt-2 grid gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
                      {pet.vaccinated && pet.vaccinated !== 'UNKNOWN' && (
                        <li className={`flex items-center gap-2 ${pet.vaccinated === 'NO' ? 'text-gray-500' : 'text-gray-800'}`}>
                          <span className={`grid h-5 w-5 place-items-center rounded-full text-[11px] font-bold ${pet.vaccinated === 'YES' ? 'bg-emerald-100 text-emerald-700' : pet.vaccinated === 'PARTIAL' ? 'bg-amber-100 text-amber-700' : 'bg-gray-100 text-gray-500'}`}>
                            {pet.vaccinated === 'NO' ? '✕' : '✓'}
                          </span>
                          {labelOf(VACCINATION, pet.vaccinated)}
                        </li>
                      )}
                      {confirmedHealth.map((flag) => (
                        <li key={flag.key} className="flex items-center gap-2 text-gray-800">
                          <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">✓</span>
                          {flag.label}
                        </li>
                      ))}
                    </ul>
                  </>
                )}

                {traits.length > 0 && (
                  <>
                    <h3 className="mt-6 font-bold">Personality</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {traits.map((trait) => (
                        <span key={trait.value} className="badge bg-cream px-3 py-1.5 text-sm font-medium text-gray-700"><span aria-hidden="true">{trait.emoji}</span>{trait.label}</span>
                      ))}
                    </div>
                  </>
                )}

                {extras.length > 0 && (
                  <>
                    <h3 className="mt-6 font-bold">Comes with</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {extras.map((item) => (
                        <span key={item.value} className="badge bg-brand-50 px-3 py-1.5 text-sm font-medium text-brand-800"><span aria-hidden="true">{item.emoji}</span>{item.label}</span>
                      ))}
                    </div>
                  </>
                )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div id="seller-reviews" className="p-5 sm:p-6">
                <p className="flex items-center gap-2 text-sm">
                  <Stars value={ratings.average} size={16} /> <b>{ratings.average.toFixed(1)}</b>
                  <span className="text-gray-500">· {ratings.count} {ratings.count === 1 ? 'review' : 'reviews'} for {pet.owner?.name?.split(' ')[0] || 'this seller'}</span>
                </p>
                <ul className="mt-3 divide-y divide-gray-100">
                  {ratings.items.map((review) => (
                    <li key={review._id} className="py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Stars value={review.rating} size={13} />
                        <span className="text-xs text-gray-400">{timeAgo(review.createdAt)}</span>
                      </div>
                      {review.comment && <p className="mt-1.5 text-sm text-gray-700">{review.comment}</p>}
                      <p className="mt-1 text-xs text-gray-500">{review.buyerName}{review.petTitle ? ` · bought "${review.petTitle}"` : ''}</p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>

        {/* Sidebar (desktop) / extra cards (phones) */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className={`card p-5 sm:p-6 ${showBuyerBar ? 'hidden lg:block' : ''}`}>
            <div className="hidden lg:block">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-3xl font-extrabold">{formatPrice(pet.price)}</p>
                  <h1 className="mt-1 font-semibold text-gray-700">{pet.title}</h1>
                </div>
                {shareAndSave}
              </div>
              {highlightRow}
              <div className="mt-4 flex items-center justify-between border-t border-gray-100 pt-4 text-xs text-gray-500">
                <span className="flex items-center gap-1"><MapPin size={13} /> {pet.location}</span>
                <span>Posted {timeAgo(pet.createdAt)}</span>
              </div>
            </div>

            <div className="space-y-2.5 lg:mt-5">
              {isOwner ? (
                <>
                  {live && <div className="alert-info">This is your ad.</div>}
                  {!unavailable && (
                    <Link to={`/edit/${pet._id}`} className="btn-outline w-full"><Pencil size={16} /> Edit ad</Link>
                  )}
                  <Link to="/profile?tab=ads" className="btn-primary w-full"><ShoppingBag size={16} /> View requests</Link>
                  <button type="button" disabled={busy} onClick={deleteListing} className="btn-danger w-full"><Trash2 size={16} /> Delete ad</button>
                </>
              ) : !live ? (
                <p className="text-center text-sm text-gray-500">Buying and chat open once this ad is approved.</p>
              ) : (
                <>
                  {isOrderBuyer && (
                    <Link to="/profile" className="alert-success flex-col !items-start">
                      <span className="font-semibold">{orderLabel(order)}</span>
                      <span className="text-xs underline">View your order</span>
                    </Link>
                  )}
                  {!unavailable && !isOrderBuyer && (
                    <button type="button" disabled={busy} onClick={requestToBuy} className="btn-accent btn-lg w-full">
                      <ShoppingBag size={18} /> Request to buy
                    </button>
                  )}
                  {!isSold(pet) && (
                    <button type="button" onClick={chatWithOwner} className="btn-outline w-full">
                      <MessageCircle size={18} /> Chat with owner
                    </button>
                  )}
                  {!unavailable && (
                    <p className="text-center text-xs text-gray-500">
                      You can pay securely after the seller accepts your request.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="card p-5 sm:p-6">
            <h2 className="text-sm font-semibold text-gray-500">Seller</h2>
            <div className="mt-3 flex items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-400 to-brand-700 text-lg font-bold text-white">
                {(pet.owner?.name || 'U').charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{pet.owner?.name || 'Pet owner'}</p>
                {ratings.count > 0 ? (
                  <a href="#seller-reviews" onClick={() => setDetailTab('reviews')} className="flex items-center gap-1.5 text-xs text-gray-600 hover:underline">
                    <Stars value={ratings.average} size={13} /> <b>{ratings.average.toFixed(1)}</b> ({ratings.count} {ratings.count === 1 ? 'review' : 'reviews'})
                  </a>
                ) : (
                  <p className="text-xs text-gray-400">No reviews yet</p>
                )}
                {memberSince && <p className="text-xs text-gray-500">Member since {memberSince}</p>}
              </div>
            </div>
            {!isOwner && !isSold(pet) && (
              user ? (
                pet.owner?.phone && (
                  <button type="button" onClick={() => setShowPhone((current) => !current)} className="btn-outline mt-4 w-full">
                    <Phone size={16} /> {showPhone ? `+91 ${pet.owner.phone}` : 'Show phone number'}
                  </button>
                )
              ) : (
                <button type="button" onClick={requireLogin} className="btn-outline mt-4 w-full">
                  <Phone size={16} /> Log in to see phone number
                </button>
              )
            )}
          </div>

          <Link to="/help?tab=safety" className="flex items-center gap-2 rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3 text-sm font-semibold text-brand-800 lg:hidden">
            <ShieldCheck size={18} className="shrink-0 text-brand-600" /> Safety tips before you buy <ChevronRight size={16} className="ml-auto" />
          </Link>
          <div className="hidden gap-3 rounded-2xl border border-brand-100 bg-brand-50 p-4 text-sm lg:flex">
            <ShieldCheck size={22} className="shrink-0 text-brand-600" />
            <div>
              <p className="font-semibold text-brand-800">Stay safe</p>
              <p className="mt-0.5 text-brand-800/80">Meet the pet in person and check its health card before paying. Never pay outside PetsMandi.</p>
            </div>
          </div>
        </aside>
      </main>

      <Footer />

      {/* Fixed action bar for buyers on phones */}
      {showBuyerBar && (
        <>
          <div className="h-20 lg:hidden" aria-hidden="true" />
          <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 px-4 pt-3 backdrop-blur lg:hidden" style={{ paddingBottom: 'calc(0.75rem + env(safe-area-inset-bottom))' }}>
            <div className="mx-auto flex max-w-xl gap-2">
              <button type="button" onClick={chatWithOwner} className="btn-outline flex-1">
                <MessageCircle size={18} /> Chat
              </button>
              {isOrderBuyer ? (
                <Link to="/profile" className="btn-primary flex-[2]">View my order</Link>
              ) : !unavailable ? (
                <button type="button" disabled={busy} onClick={requestToBuy} className="btn-accent flex-[2]">
                  <ShoppingBag size={18} /> Request to buy
                </button>
              ) : (
                <span className="btn flex-[2] bg-amber-50 text-amber-700">Reserved</span>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
