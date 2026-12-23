import { useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Clock, CreditCard, Heart, LogOut, Mail, MessageCircle, Package, Pencil, Phone, Plus, ShoppingBag, Trash2, XCircle } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { useToast } from '../components/Toast';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import BackButton from '../components/BackButton';
import PetCard, { StatusPill } from '../components/PetCard';
import Stars, { StarPicker } from '../components/Stars';
import OrderProgress from '../components/OrderProgress';
import { fireConfetti } from '../lib/motion';
import { PLACEHOLDER_IMAGE, errorMessage, formatPrice, isSold } from '../lib/format';

const loadRazorpayScript = () => new Promise((resolve) => {
  if (window.Razorpay) return resolve(true);
  const script = document.createElement('script');
  script.src = 'https://checkout.razorpay.com/v1/checkout.js';
  script.onload = () => resolve(Boolean(window.Razorpay));
  script.onerror = () => resolve(false);
  document.body.appendChild(script);
});

const TONES = {
  waiting: 'bg-amber-50 text-amber-700',
  action: 'bg-brand-50 text-brand-700',
  good: 'bg-emerald-50 text-emerald-700',
  bad: 'bg-red-50 text-red-700',
  muted: 'bg-gray-100 text-gray-600'
};

// Human-readable status plus a colour for the badge.
function transactionStatus(t) {
  if (t.status === 'PENDING') return ['Waiting for seller', 'waiting'];
  if (t.status === 'REJECTED') return ['Declined', 'muted'];
  if (t.orderStatus === 'COMPLETED') return ['Completed', 'good'];
  if (t.orderStatus === 'CANCELLED') return ['Cancelled', 'muted'];
  if (t.paymentReconciliationStatus === 'REVIEW_REQUIRED' || t.paymentStatus === 'PAYMENT_NOT_VERIFIED') return ['Payment under review', 'bad'];
  if (t.orderStatus === 'SELLER_CONFIRMED') return ['Seller confirmed · awaiting handover', 'action'];
  if (['AWAITING_SELLER_CONFIRMATION', 'CONFIRMED'].includes(t.orderStatus)) return ['Paid · awaiting seller', 'good'];
  if (t.paymentStatus === 'PAYMENT_CONFIRMED') return ['Paid', 'good'];
  if (t.paymentStatus === 'PAYMENT_IN_PROGRESS') return ['Payment started', 'waiting'];
  if (t.status === 'APPROVED') return ['Accepted · pay now', 'action'];
  return ['Pending', 'waiting'];
}

function StatusBadge({ transaction }) {
  const [label, tone] = transactionStatus(transaction);
  return <span className={`badge ${TONES[tone]}`}>{label}</span>;
}

const listingId = (listing) => String(listing?._id || listing || '');

// Cancelling is allowed until money is confirmed or under review.
const isCancellable = (t) =>
  !['PAYMENT_CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED'].includes(t.status) &&
  !['PAYMENT_CONFIRMED', 'ORDER_COMPLETED', 'PAYMENT_NOT_VERIFIED'].includes(t.paymentStatus) &&
  !['COMPLETED', 'CANCELLED'].includes(t.orderStatus) &&
  t.paymentReconciliationStatus !== 'REVIEW_REQUIRED';

const canChat = (t) =>
  !['REJECTED', 'COMPLETED'].includes(t.status) && !['COMPLETED', 'CANCELLED'].includes(t.orderStatus);

const TABS = [
  { key: 'purchases', label: 'Purchases', icon: ShoppingBag },
  { key: 'ads', label: 'My ads', icon: Package },
  { key: 'saved', label: 'Saved', icon: Heart }
];

export default function Profile() {
  const { user, logout } = useContext(AuthContext);
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === searchParams.get('tab')) ? searchParams.get('tab') : 'purchases';

  const [myPets, setMyPets] = useState([]);
  const [transactions, setTransactions] = useState([]);
  const [wishlist, setWishlist] = useState([]);
  const [sellerPayouts, setSellerPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [paymentMessages, setPaymentMessages] = useState({});
  const [busyId, setBusyId] = useState('');
  const [myReviews, setMyReviews] = useState({});
  const [ratingFor, setRatingFor] = useState('');
  const [ratingValue, setRatingValue] = useState(0);
  const [ratingComment, setRatingComment] = useState('');

  const setMessage = (id, text) => setPaymentMessages((messages) => ({ ...messages, [id]: text }));

  const refreshTransactions = async () => {
    const [orders, payouts] = await Promise.all([
      axios.get('/api/purchase-requests'),
      axios.get('/api/payouts/seller')
    ]);
    setTransactions(orders.data);
    setSellerPayouts(payouts.data);
  };

  const refreshPets = () => axios.get('/api/pets/my-pets').then((res) => setMyPets(res.data));

  useEffect(() => {
    Promise.allSettled([
      refreshPets(),
      refreshTransactions(),
      axios.get('/api/wishlist').then((res) => setWishlist(res.data)),
      axios.get('/api/reviews/mine').then((res) => setMyReviews(Object.fromEntries(res.data.map((r) => [r.purchaseRequest, r.rating]))))
    ]).finally(() => setLoading(false));

    const timer = window.setInterval(() => { refreshTransactions().catch(() => {}); }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  const startRazorpayCheckout = async (transaction) => {
    setBusyId(transaction._id);
    setMessage(transaction._id, '');
    try {
      const { data: checkout } = await axios.post(`/api/purchase-requests/${transaction._id}/razorpay/order`);
      if (!await loadRazorpayScript()) {
        throw new Error('Unable to load Razorpay Checkout. Check your internet connection and try again.');
      }

      const checkoutWindow = new window.Razorpay({
        key: checkout.keyId,
        amount: checkout.amount,
        currency: checkout.currency,
        name: checkout.name,
        description: checkout.description,
        order_id: checkout.orderId,
        prefill: checkout.prefill,
        notes: checkout.notes,
        theme: { color: '#187d68' },
        handler: async (response) => {
          setMessage(transaction._id, 'Verifying your payment securely...');
          try {
            const { data } = await axios.post('/api/purchase-requests/razorpay/verify', response);
            setMessage(transaction._id, data.message);
            toast(data.message, 'success');
          } catch (error) {
            setMessage(transaction._id, errorMessage(error, 'Payment status is being verified. Refresh the order before trying again.'));
          } finally {
            setBusyId('');
            refreshTransactions().catch(() => {});
          }
        },
        modal: {
          ondismiss: () => {
            setBusyId('');
            setMessage(transaction._id, 'Checkout was closed. Payment is not confirmed unless Razorpay verifies it.');
          }
        }
      });

      checkoutWindow.on('payment.failed', (event) => {
        setBusyId('');
        setMessage(transaction._id, event.error?.description || 'Payment failed. You can retry securely.');
      });
      checkoutWindow.open();
    } catch (error) {
      setBusyId('');
      setMessage(transaction._id, errorMessage(error, error.message || 'Unable to start Razorpay Checkout.'));
    }
  };

  const orderAction = async (transaction, path, body, { confirm, success } = {}) => {
    if (confirm && !window.confirm(confirm)) return;
    setBusyId(transaction._id);
    try {
      await axios.patch(`/api/purchase-requests/${transaction._id}/${path}`, body);
      if (path === 'handover') fireConfetti();
      await Promise.all([refreshTransactions(), refreshPets()]);
      if (success) toast(success, 'success');
    } catch (error) {
      setMessage(transaction._id, errorMessage(error, 'Unable to update this order. Refresh and try again.'));
    } finally {
      setBusyId('');
    }
  };

  const openRating = (transaction) => {
    setRatingFor(transaction._id);
    setRatingValue(0);
    setRatingComment('');
  };

  const submitRating = async (transaction) => {
    if (!ratingValue) return;
    setBusyId(transaction._id);
    try {
      await axios.post('/api/reviews', { purchaseRequestId: transaction._id, rating: ratingValue, comment: ratingComment });
      setMyReviews((current) => ({ ...current, [transaction._id]: ratingValue }));
      setRatingFor('');
      toast('Thanks for rating the seller!', 'success');
    } catch (error) {
      toast(errorMessage(error, 'Unable to save your rating.'), 'error');
    } finally {
      setBusyId('');
    }
  };

  const deletePet = async (pet) => {
    if (!window.confirm(`Delete "${pet.title}"? This cannot be undone.`)) return;
    try {
      await axios.delete(`/api/pets/${pet._id}`);
      await Promise.all([refreshPets(), refreshTransactions()]);
      toast('Ad deleted.', 'success');
    } catch (error) {
      toast(errorMessage(error, 'Unable to delete this ad.'), 'error');
    }
  };

  const purchases = transactions.filter((t) => String(t.buyer?._id) === String(user?.id));
  const postedAds = myPets.map((pet) => ({
    pet,
    requests: transactions.filter((t) => listingId(t.pet) === String(pet._id))
  }));
  const payoutFor = (t) => sellerPayouts.find((payout) => String(payout.purchaseRequestId) === String(t._id));
  const counts = { purchases: purchases.length, ads: myPets.length, saved: wishlist.length };

  const onLogout = () => { logout(); navigate('/', { replace: true }); };

  return (
    <div className="min-h-screen">
      <Navbar />

      <main className="container-page py-5 sm:py-8">
        <BackButton className="mb-3" />
        {/* Header */}
        <section className="card overflow-hidden">
          <div className="hidden h-24 bg-gradient-to-r from-brand-600 via-brand-500 to-accent-400 sm:block" />
          <div className="flex items-center gap-3 p-4 sm:flex-row sm:items-end sm:justify-between sm:gap-4 sm:px-6 sm:pb-6 sm:pt-0">
            <div className="flex min-w-0 flex-1 items-center gap-3 sm:items-end sm:gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-700 text-xl font-extrabold text-white shadow-soft sm:-mt-10 sm:h-20 sm:w-20 sm:border-4 sm:border-white sm:text-3xl">
                {(user?.name || 'U').charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0 sm:pb-1">
                <h1 className="truncate text-lg font-extrabold sm:text-2xl">{user?.name}</h1>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-gray-500 sm:mt-1">
                  {user?.email && <span className="flex min-w-0 items-center gap-1.5"><Mail size={14} className="hidden shrink-0 sm:block" /> <span className="truncate">{user.email}</span></span>}
                  {user?.phone && <span className="hidden items-center gap-1.5 sm:flex"><Phone size={14} /> +91 {user.phone}</span>}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 gap-2">
              <Link to="/sell" className="btn-accent hidden sm:inline-flex"><Plus size={16} /> Post a pet</Link>
              <button type="button" onClick={onLogout} aria-label="Log out" className="btn-outline px-3 sm:px-4"><LogOut size={16} /> <span className="hidden sm:inline">Log out</span></button>
            </div>
          </div>
        </section>

        {/* Tabs */}
        <div role="tablist" className="mt-6 flex gap-1 overflow-x-auto rounded-2xl bg-gray-100 p-1">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setSearchParams({ tab: key })}
              className={`flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2.5 text-sm font-semibold transition sm:gap-2 sm:px-4 ${
                tab === key ? 'bg-white text-ink shadow-sm' : 'text-gray-500 hover:text-ink'
              }`}>
              <Icon size={16} className="hidden sm:block" /> {label}
              <span className={`rounded-full px-2 text-xs ${tab === key ? 'bg-brand-50 text-brand-700' : 'bg-gray-200 text-gray-500'}`}>{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="mt-6">
          {loading && <div className="grid gap-4 md:grid-cols-2">{[0, 1].map((i) => <div key={i} className="card h-48 animate-pulse" />)}</div>}

          {/* Purchases */}
          {!loading && tab === 'purchases' && (
            purchases.length === 0 ? (
              <Empty icon={ShoppingBag} title="No purchases yet" text="When you request to buy a pet, you can track it here." cta={<Link to="/" className="btn-primary">Browse pets</Link>} />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {purchases.map((t) => (
                  <article key={t._id} className="card overflow-hidden">
                    <OrderHeader transaction={t} subtitle={`Seller: ${t.seller?.name || '—'}`} />
                    <div className="space-y-3 border-t border-gray-100 px-4 py-4 text-sm sm:px-5">
                      <OrderProgress transaction={t} role="buyer" />
                      <p className="break-all text-xs text-gray-400">Order {t.orderId}</p>
                      {t.paymentReconciliationStatus === 'REVIEW_REQUIRED' && (
                        <p className="alert-error text-xs">This payment is being reviewed. Please contact PetsMandi support before paying again.</p>
                      )}
                      {paymentMessages[t._id] && <p role="status" className="alert-info text-xs">{paymentMessages[t._id]}</p>}
                      <div className="flex flex-wrap gap-2">
                        {t.status === 'APPROVED' && t.paymentStatus !== 'PAYMENT_CONFIRMED' && t.paymentReconciliationStatus !== 'REVIEW_REQUIRED' && (
                          <button type="button" disabled={busyId === t._id} onClick={() => startRazorpayCheckout(t)} className="btn-accent btn-sm">
                            <CreditCard size={14} /> {busyId === t._id ? 'Opening...' : `Pay ${formatPrice(t.amount)}`}
                          </button>
                        )}
                        {t.status === 'PAYMENT_CONFIRMED' && t.orderStatus === 'SELLER_CONFIRMED' && (
                          <button type="button" disabled={busyId === t._id} className="btn-success btn-sm"
                            onClick={() => orderAction(t, 'handover', undefined, { confirm: 'Confirm that you have received the pet? This completes the order.', success: 'Order completed. Enjoy your new friend! 🐾' })}>
                            I received the pet
                          </button>
                        )}
                        {canChat(t) && t.pet && t.seller?._id && (
                          <button type="button" onClick={() => navigate(`/chat/${listingId(t.pet)}/${t.seller._id}`)} className="btn-outline btn-sm">
                            <MessageCircle size={14} /> Chat with seller
                          </button>
                        )}
                        {isCancellable(t) && (
                          <button type="button" disabled={busyId === t._id} className="btn-danger btn-sm"
                            onClick={() => orderAction(t, 'status', { action: 'CANCEL' }, { confirm: 'Cancel this purchase request?', success: 'Request cancelled.' })}>
                            Cancel
                          </button>
                        )}
                        {t.orderStatus === 'COMPLETED' && !myReviews[t._id] && ratingFor !== t._id && (
                          <button type="button" onClick={() => openRating(t)} className="btn-accent btn-sm">Rate the seller</button>
                        )}
                        {myReviews[t._id] && (
                          <span className="inline-flex items-center gap-1.5 text-xs text-gray-500">You rated <Stars value={myReviews[t._id]} size={13} /></span>
                        )}
                      </div>
                      {ratingFor === t._id && (
                        <div className="space-y-3 rounded-2xl border border-amber-100 bg-amber-50/50 p-4">
                          <p className="text-sm font-semibold">How was your experience with {t.seller?.name || 'the seller'}?</p>
                          <StarPicker value={ratingValue} onChange={setRatingValue} />
                          <textarea rows={2} maxLength={500} value={ratingComment} onChange={(e) => setRatingComment(e.target.value)}
                            className="input" placeholder="Optional: was the pet as described? Was the seller helpful?" aria-label="Comment" />
                          <div className="flex gap-2">
                            <button type="button" disabled={!ratingValue || busyId === t._id} onClick={() => submitRating(t)} className="btn-primary btn-sm">Submit rating</button>
                            <button type="button" onClick={() => setRatingFor('')} className="btn-ghost btn-sm">Cancel</button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {/* My ads */}
          {!loading && tab === 'ads' && (
            postedAds.length === 0 ? (
              <Empty icon={Package} title="You haven't posted any pets" text="Post an ad in under two minutes. It's free." cta={<Link to="/sell" className="btn-accent">Post a pet</Link>} />
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                {postedAds.map(({ pet, requests }) => {
                  const editable = pet.status === 'AVAILABLE' && !pet.isSold;
                  return (
                    <article key={pet._id} className="card overflow-hidden">
                      <div className="flex gap-4 p-5">
                        <Link to={`/pet/${pet._id}`} className="relative shrink-0">
                          <img src={pet.images?.[0] || PLACEHOLDER_IMAGE} alt={pet.title} className="h-24 w-24 rounded-xl object-cover" />
                          <StatusPill pet={pet} className="absolute left-1.5 top-1.5" />
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link to={`/pet/${pet._id}`} className="line-clamp-1 font-semibold hover:text-brand-700">{pet.title}</Link>
                          <p className="text-lg font-extrabold">{formatPrice(pet.price)}</p>
                          {pet.moderationStatus === 'PENDING' && <span className="badge bg-amber-50 text-amber-700"><Clock size={12} /> In review · hidden from buyers</span>}
                          {pet.moderationStatus === 'REJECTED' && <span className="badge bg-red-50 text-red-700"><XCircle size={12} /> Not approved</span>}
                          {pet.moderationStatus === 'APPROVED' && <p className="text-xs text-gray-500">Live · {requests.length} {requests.length === 1 ? 'request' : 'requests'}</p>}
                          <div className="mt-2 flex gap-2">
                            {editable && <Link to={`/edit/${pet._id}`} className="btn-outline btn-sm"><Pencil size={13} /> {pet.moderationStatus === 'REJECTED' ? 'Fix & resubmit' : 'Edit'}</Link>}
                            {!isSold(pet) && <button type="button" onClick={() => deletePet(pet)} className="btn-danger btn-sm"><Trash2 size={13} /> Delete</button>}
                          </div>
                        </div>
                      </div>

                      {pet.moderationStatus === 'REJECTED' && pet.rejectionReason && (
                        <p className="alert-error mx-5 mb-4 text-xs"><XCircle size={14} className="mt-0.5 shrink-0" /> <span><b>Reason:</b> {pet.rejectionReason}</span></p>
                      )}
                      <div className="divide-y divide-gray-100 border-t border-gray-100 bg-gray-50/50">
                        {requests.length === 0 && <p className="px-5 py-4 text-sm text-gray-500">No requests from buyers yet.</p>}
                        {requests.map((t) => {
                          const payout = payoutFor(t);
                          return (
                            <div key={t._id} className="space-y-3 px-4 py-4 text-sm sm:px-5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-semibold">{t.buyer?.name || 'Buyer'}</p>
                                <StatusBadge transaction={t} />
                              </div>
                              <OrderProgress transaction={t} role="seller" />
                              {t.paymentStatus === 'PAYMENT_CONFIRMED' && (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                                  <p className="font-semibold">Payment of {formatPrice(t.amount)} received.</p>
                                  {payout && (
                                    <p className="mt-1">
                                      Platform fee ({payout.feePercent}%): {formatPrice(payout.marketplaceFee)} · You receive: <b>{formatPrice(payout.sellerAmount)}</b>
                                      <span className="block text-emerald-700/70">Payout is a simulation; no bank transfer has been made.</span>
                                    </p>
                                  )}
                                </div>
                              )}
                              {t.paymentReconciliationStatus === 'REVIEW_REQUIRED' && <p className="alert-error text-xs">This payment needs a support review.</p>}
                              {paymentMessages[t._id] && <p role="status" className="alert-info text-xs">{paymentMessages[t._id]}</p>}
                              <div className="flex flex-wrap gap-2">
                                {t.status === 'PENDING' && (
                                  <>
                                    <button type="button" disabled={busyId === t._id} className="btn-success btn-sm"
                                      onClick={() => orderAction(t, 'approve', undefined, { confirm: `Accept ${t.buyer?.name || 'this buyer'}'s request? The pet will be reserved for them and other requests will be declined.`, success: 'Request accepted. The buyer can now pay.' })}>
                                      Accept
                                    </button>
                                    <button type="button" disabled={busyId === t._id} className="btn-danger btn-sm"
                                      onClick={() => orderAction(t, 'reject', undefined, { confirm: 'Decline this request?', success: 'Request declined.' })}>
                                      Decline
                                    </button>
                                  </>
                                )}
                                {t.paymentStatus === 'PAYMENT_CONFIRMED' && ['AWAITING_SELLER_CONFIRMATION', 'CONFIRMED'].includes(t.orderStatus) && (
                                  <button type="button" disabled={busyId === t._id} className="btn-success btn-sm"
                                    onClick={() => orderAction(t, 'seller-confirm', undefined, { success: 'Order confirmed. Hand over the pet to the buyer.' })}>
                                    Confirm order
                                  </button>
                                )}
                                {canChat(t) && t.buyer?._id && (
                                  <button type="button" onClick={() => navigate(`/chat/${listingId(t.pet)}/${t.buyer._id}`)} className="btn-outline btn-sm">
                                    <MessageCircle size={14} /> Chat
                                  </button>
                                )}
                                {t.status === 'APPROVED' && isCancellable(t) && (
                                  <button type="button" disabled={busyId === t._id} className="btn-danger btn-sm"
                                    onClick={() => orderAction(t, 'status', { action: 'CANCEL' }, { confirm: 'Cancel this reservation? The pet will be available to other buyers again.', success: 'Reservation cancelled.' })}>
                                    Cancel reservation
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </article>
                  );
                })}
              </div>
            )
          )}

          {/* Saved */}
          {!loading && tab === 'saved' && (
            wishlist.length === 0 ? (
              <Empty icon={Heart} title="No saved pets" text="Tap the heart on any pet to save it for later." cta={<Link to="/" className="btn-primary">Browse pets</Link>} />
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                {wishlist.map((pet) => <PetCard key={pet._id} pet={pet} />)}
              </div>
            )
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

function OrderHeader({ transaction: t, subtitle }) {
  const body = (
    <>
      <img src={t.pet?.images?.[0] || PLACEHOLDER_IMAGE} alt="" className="h-20 w-20 shrink-0 rounded-xl object-cover" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-semibold">{t.pet?.title || 'Listing no longer available'}</p>
        <p className="font-extrabold">{formatPrice(t.amount)}</p>
        <p className="text-xs text-gray-500">{subtitle}</p>
        <div className="mt-1.5"><StatusBadge transaction={t} /></div>
      </div>
    </>
  );
  return t.pet
    ? <Link to={`/pet/${listingId(t.pet)}`} className="flex gap-3 p-4 transition hover:bg-gray-50 sm:gap-4 sm:p-5">{body}</Link>
    : <div className="flex gap-3 p-4 sm:gap-4 sm:p-5">{body}</div>;
}

function Empty({ icon: Icon, title, text, cta }) {
  return (
    <div className="card p-12 text-center">
      <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600"><Icon size={26} /></span>
      <h2 className="mt-4 font-bold">{title}</h2>
      <p className="mt-1 text-sm text-gray-500">{text}</p>
      <div className="mt-5">{cta}</div>
    </div>
  );
}
