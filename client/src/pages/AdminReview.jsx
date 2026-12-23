import { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, CheckCircle2, ClipboardCheck, Clock, ExternalLink, Mail, Phone, ShieldCheck, X, XCircle } from 'lucide-react';
import { useToast } from '../components/Toast';
import Navbar from '../components/Navbar';
import PageHeader from '../components/PageHeader';
import { PLACEHOLDER_IMAGE, errorMessage, formatAge, formatPrice, timeAgo } from '../lib/format';
import { HEALTH_FLAGS, TRAITS, VACCINATION, genderOf, labelOf } from '../lib/petOptions';

const TABS = [
  { key: 'PENDING', label: 'Waiting', icon: Clock },
  { key: 'APPROVED', label: 'Approved', icon: CheckCircle2 },
  { key: 'REJECTED', label: 'Rejected', icon: XCircle }
];

const REJECT_REASONS = [
  'Photos are unclear, stock images, or not of the actual pet.',
  'Protected or wild species cannot be sold (Wildlife Protection Act).',
  'The pet appears too young to be separated from its mother.',
  'Price looks unrealistic or misleading.',
  'Important details are missing (age, vaccination, health).',
  'Phone numbers, links or outside payment requests are not allowed in the ad.',
  'This is a duplicate of another ad.'
];

const CHECKLIST = [
  'Photos show a real pet that matches the title and description',
  'Not a protected or wild species (e.g. Indian parakeets, munias, star tortoises)',
  'Age makes sense: puppies and kittens should be at least 8 weeks old',
  'Price is realistic for the breed',
  'No phone numbers, links or "pay outside PetsMandi" requests in the text'
];

function ReviewCard({ pet, onDone }) {
  const toast = useToast();
  const [activeImage, setActiveImage] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const images = pet.images?.length ? pet.images : [PLACEHOLDER_IMAGE];
  const pending = pet.moderationStatus === 'PENDING';
  const history = pet.sellerHistory || { total: 0, rejected: 0 };

  const decide = async (decision) => {
    setBusy(true);
    try {
      const { data } = await axios.patch(`/api/admin/pets/${pet._id}/${decision}`, decision === 'reject' ? { reason } : undefined);
      toast(data.message, decision === 'approve' ? 'success' : 'info');
      onDone();
    } catch (error) {
      toast(errorMessage(error, 'Unable to save the review.'), 'error');
      setBusy(false);
    }
  };

  return (
    <article className="card overflow-hidden">
      <div className="grid gap-0 lg:grid-cols-5">
        {/* Photos */}
        <div className="bg-gray-900 lg:col-span-2">
          <img src={images[activeImage]} alt={pet.title} className="aspect-[4/3] w-full object-contain" />
          {images.length > 1 && (
            <div className="flex gap-1.5 overflow-x-auto p-2">
              {images.map((src, index) => (
                <button key={src} type="button" onClick={() => setActiveImage(index)} aria-label={`Photo ${index + 1}`}
                  className={`h-14 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${index === activeImage ? 'border-accent-400' : 'border-transparent opacity-60 hover:opacity-100'}`}>
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {!pet.images?.length && <p className="px-3 pb-3 text-xs text-amber-300">No photos uploaded. Showing placeholder.</p>}
        </div>

        {/* Details */}
        <div className="space-y-4 p-5 lg:col-span-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold">{pet.title}</h2>
              <p className="text-xl font-extrabold text-brand-700">{formatPrice(pet.price)}</p>
            </div>
            <span className="badge bg-gray-100 text-gray-600">
              <Clock size={12} /> {pending ? `Waiting ${timeAgo(pet.submittedAt || pet.createdAt)}` : `Reviewed ${timeAgo(pet.reviewedAt)}`}
            </span>
          </div>

          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            {[['Category', pet.category], ['Breed', pet.breed], ['Age', formatAge(pet.age)], ['Location', pet.location]].map(([label, value]) => (
              <div key={label} className="rounded-xl bg-cream px-3 py-2">
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd className="truncate font-semibold">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {pet.gender && pet.gender !== 'UNKNOWN' && <span className="badge bg-gray-100 text-gray-700">{genderOf(pet.gender)?.symbol} {genderOf(pet.gender)?.label}</span>}
            {pet.color && <span className="badge bg-gray-100 text-gray-700">{pet.color}</span>}
            <span className={`badge ${pet.vaccinated === 'YES' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>{labelOf(VACCINATION, pet.vaccinated || 'UNKNOWN')}</span>
            {HEALTH_FLAGS.filter((flag) => pet.health?.[flag.key]).map((flag) => <span key={flag.key} className="badge bg-emerald-50 text-emerald-700">✓ {flag.label}</span>)}
            {TRAITS.filter((trait) => pet.traits?.includes(trait.value)).map((trait) => <span key={trait.value} className="badge bg-cream text-gray-700">{trait.emoji} {trait.label}</span>)}
          </div>

          <p className="max-h-32 overflow-y-auto whitespace-pre-line rounded-xl border border-gray-100 p-3 text-sm text-gray-700">{pet.description}</p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span className="font-semibold">{pet.owner?.name || 'Unknown seller'}</span>
            {pet.owner?.email && <span className="flex items-center gap-1 text-gray-500"><Mail size={13} /> {pet.owner.email}</span>}
            {pet.owner?.phone && <span className="flex items-center gap-1 text-gray-500"><Phone size={13} /> +91 {pet.owner.phone}</span>}
            <span className={`badge ${history.rejected > 0 ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
              {history.total} {history.total === 1 ? 'ad' : 'ads'} · {history.rejected} rejected
            </span>
          </div>

          {pet.moderationStatus === 'REJECTED' && (
            <p className="alert-error text-sm"><XCircle size={16} className="mt-0.5 shrink-0" /> {pet.rejectionReason}</p>
          )}
          {pet.moderationStatus === 'APPROVED' && pet.reviewedBy?.name && (
            <p className="text-xs text-gray-500">Approved by {pet.reviewedBy.name}</p>
          )}

          {/* Actions */}
          {pending && !rejecting && (
            <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-4">
              <button type="button" disabled={busy} onClick={() => decide('approve')} className="btn-success"><Check size={16} /> Approve & publish</button>
              <button type="button" disabled={busy} onClick={() => setRejecting(true)} className="btn-danger"><X size={16} /> Reject</button>
            </div>
          )}

          {pending && rejecting && (
            <div className="space-y-3 rounded-2xl border border-red-100 bg-red-50/50 p-4">
              <p className="text-sm font-semibold">Why is this ad being rejected? The seller will see this.</p>
              <div className="flex flex-wrap gap-1.5">
                {REJECT_REASONS.map((preset) => (
                  <button key={preset} type="button" onClick={() => setReason(preset)}
                    className={`rounded-full border px-3 py-1 text-left text-xs transition ${reason === preset ? 'border-red-400 bg-white font-semibold text-red-700' : 'border-gray-200 bg-white text-gray-600 hover:border-red-200'}`}>
                    {preset}
                  </button>
                ))}
              </div>
              <textarea rows={2} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} className="input" placeholder="Or write your own reason..." aria-label="Rejection reason" />
              <div className="flex gap-2">
                <button type="button" disabled={busy || !reason.trim()} onClick={() => decide('reject')} className="btn bg-red-600 text-white hover:bg-red-700">Reject ad</button>
                <button type="button" disabled={busy} onClick={() => { setRejecting(false); setReason(''); }} className="btn-ghost">Back</button>
              </div>
            </div>
          )}

          {!pending && (
            <Link to={`/pet/${pet._id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline">
              View ad <ExternalLink size={13} />
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

export default function AdminReview() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = TABS.some((t) => t.key === searchParams.get('status')) ? searchParams.get('status') : 'PENDING';
  const [pets, setPets] = useState([]);
  const [counts, setCounts] = useState({ PENDING: 0, APPROVED: 0, REJECTED: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setError('');
    return Promise.all([
      axios.get('/api/admin/pets', { params: { status: tab } }),
      axios.get('/api/admin/stats')
    ])
      .then(([list, stats]) => { setPets(list.data); setCounts(stats.data); })
      .catch((err) => setError(errorMessage(err, 'Unable to load ads.')))
      .finally(() => setLoading(false));
  }, [tab]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  return (
    <div className="min-h-screen pb-16">
      <Navbar />
      <main className="container-page py-5 sm:py-8">
        <PageHeader
          title="Ad review"
          subtitle="New and edited ads stay hidden from buyers until you approve them."
          badge={<span className="badge mb-2 bg-brand-50 text-brand-700"><ShieldCheck size={13} /> Admin</span>}
        />

        <div role="tablist" className="flex gap-1 overflow-x-auto rounded-2xl bg-gray-100 p-1 sm:max-w-lg">
          {TABS.map(({ key, label, icon: Icon }) => (
            <button key={key} role="tab" type="button" aria-selected={tab === key} onClick={() => setSearchParams({ status: key })}
              className={`flex flex-1 shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${tab === key ? 'bg-white text-ink shadow-sm' : 'text-gray-500 hover:text-ink'}`}>
              <Icon size={16} /> {label}
              <span className={`rounded-full px-2 text-xs ${key === 'PENDING' && counts.PENDING > 0 ? 'bg-accent-500 text-white' : 'bg-gray-200 text-gray-600'}`}>{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 xl:grid-cols-4">
          <div className="space-y-5 xl:col-span-3">
            {error && <p role="alert" className="alert-error">{error}</p>}
            {loading && [0, 1].map((i) => <div key={i} className="card h-72 animate-pulse" />)}
            {!loading && !error && pets.length === 0 && (
              <div className="card p-12 text-center">
                <CheckCircle2 size={44} className="mx-auto text-emerald-500" />
                <h2 className="mt-3 font-bold">{tab === 'PENDING' ? 'All caught up!' : 'Nothing here yet'}</h2>
                <p className="mt-1 text-sm text-gray-500">{tab === 'PENDING' ? 'There are no ads waiting for review.' : 'Reviewed ads will appear here.'}</p>
              </div>
            )}
            {!loading && pets.map((pet) => <ReviewCard key={pet._id} pet={pet} onDone={load} />)}
          </div>

          <aside className="xl:sticky xl:top-24 xl:self-start">
            <div className="card p-5">
              <h2 className="flex items-center gap-2 font-bold"><ClipboardCheck size={18} className="text-brand-600" /> Review checklist</h2>
              <ul className="mt-3 space-y-2.5 text-sm text-gray-600">
                {CHECKLIST.map((item) => (
                  <li key={item} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0 text-brand-500" /> {item}</li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-gray-400">If anything is unclear, reject with a clear reason. The seller can edit the ad and resubmit it.</p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}
