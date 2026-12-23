import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, MapPin, RotateCcw, Sparkles } from 'lucide-react';
import { PLACEHOLDER_IMAGE, formatAge, formatPrice, isSold, timeAgo } from '../lib/format';
import { HEALTH_FLAGS, TRAITS, VACCINATION, genderOf, labelOf } from '../lib/petOptions';
import Tilt from './Tilt';
import HeartBurst from './HeartBurst';

export function StatusPill({ pet, className = '' }) {
  if (isSold(pet)) {
    return <span className={`badge bg-gray-900/80 text-white backdrop-blur ${className}`}>Sold</span>;
  }
  if (pet.status === 'RESERVED') {
    return <span className={`badge bg-amber-500 text-white ${className}`}>Reserved</span>;
  }
  return null;
}

// Back of the card: health and personality at a glance.
// Always rendered (so the flip animates both ways) but unreachable while hidden.
function CardBack({ pet, visible, onFlipBack }) {
  const id = String(pet._id);
  const focusable = visible ? 0 : -1;
  const health = HEALTH_FLAGS.filter((flag) => pet.health?.[flag.key]);
  const traits = TRAITS.filter((trait) => pet.traits?.includes(trait.value));
  const gender = genderOf(pet.gender);

  return (
    <div aria-hidden={!visible} className="flip-face flip-back absolute inset-0 flex flex-col overflow-hidden rounded-2xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="line-clamp-1 text-sm font-bold leading-snug text-ink sm:line-clamp-2 sm:text-base">{pet.title}</p>
        <button type="button" tabIndex={focusable} onClick={onFlipBack} aria-label="Show photo"
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-gray-600 shadow-sm hover:text-ink">
          <RotateCcw size={15} />
        </button>
      </div>

      <div className="mt-1.5 min-h-0 flex-1 overflow-hidden">
      <ul className="space-y-0.5 text-xs text-gray-700 sm:space-y-1 sm:text-sm">
        {gender && pet.gender !== 'UNKNOWN' && <li>{gender.symbol} {gender.label} · {formatAge(pet.age)}</li>}
        {pet.vaccinated && pet.vaccinated !== 'UNKNOWN' && (
          <li className={pet.vaccinated === 'YES' ? 'font-semibold text-emerald-700' : ''}>
            {pet.vaccinated === 'NO' ? '✕' : '✓'} {labelOf(VACCINATION, pet.vaccinated)}
          </li>
        )}
        {health.slice(0, 2).map((flag) => <li key={flag.key} className="text-emerald-700">✓ {flag.label}</li>)}
        {health.length === 0 && (!pet.vaccinated || pet.vaccinated === 'UNKNOWN') && (
          <li className="text-gray-500">Ask the owner about health and vaccinations.</li>
        )}
      </ul>

      {traits.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {traits.slice(0, 2).map((trait) => (
            <span key={trait.value} className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-gray-700 shadow-sm">{trait.emoji} {trait.label}</span>
          ))}
        </div>
      )}

      </div>

      <Link to={`/pet/${id}`} tabIndex={focusable} className="btn-primary btn-sm mt-2 w-full shrink-0">See details</Link>
    </div>
  );
}

export default function PetCard({ pet, saved = false, busy = false, onToggleSave }) {
  const id = String(pet._id);
  const [flipped, setFlipped] = useState(false);
  const [burst, setBurst] = useState(0);
  const frontFocus = flipped ? -1 : 0;

  const toggleSave = (event) => {
    if (!saved) setBurst((n) => n + 1);
    onToggleSave(event, id);
  };

  return (
    <Tilt className="min-w-0 rounded-2xl">
      <div className={`flip-inner relative h-full ${flipped ? 'is-flipped' : ''}`}>
        {/* Front */}
        <article aria-hidden={flipped} className="flip-face group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-gray-200/80 bg-white shadow-soft transition-shadow duration-200 hover:shadow-lift">
          <Link to={`/pet/${id}`} tabIndex={frontFocus} className="relative block aspect-[4/3] overflow-hidden bg-gray-100" aria-label={`View ${pet.title}`}>
            <img
              src={pet.images?.[0] || PLACEHOLDER_IMAGE}
              alt={pet.title}
              loading="lazy"
              className={`h-full w-full object-cover transition duration-500 group-hover:scale-105 ${isSold(pet) ? 'grayscale-[40%]' : ''}`}
            />
            {pet.vaccinated === 'YES' ? (
              <span className="badge absolute bottom-2 left-2 bg-emerald-600/90 text-white backdrop-blur sm:bottom-3 sm:left-3">✓ Vaccinated</span>
            ) : (
              <span className="badge absolute bottom-2 left-2 hidden bg-white/90 text-gray-700 backdrop-blur sm:bottom-3 sm:left-3 sm:inline-flex">{pet.category}</span>
            )}
            <StatusPill pet={pet} className="absolute left-2 top-2 sm:left-3 sm:top-3" />
          </Link>

          {onToggleSave && (
            <button
              type="button"
              tabIndex={frontFocus}
              disabled={busy}
              onClick={toggleSave}
              aria-label={saved ? 'Remove from saved' : 'Save this pet'}
              aria-pressed={saved}
              className={`absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-white/95 shadow-sm backdrop-blur transition hover:scale-110 disabled:opacity-50 sm:right-3 sm:top-3 sm:h-9 sm:w-9 ${saved ? 'text-accent-500' : 'text-gray-600'}`}
            >
              <Heart key={saved ? 'on' : 'off'} size={16} fill={saved ? 'currentColor' : 'none'} className={saved ? 'animate-heart-pop' : ''} />
              <HeartBurst burstKey={burst} />
            </button>
          )}

          <Link to={`/pet/${id}`} tabIndex={frontFocus} className="flex flex-1 flex-col p-3 sm:p-4 sm:pr-12">
            <p className="text-base font-extrabold text-ink sm:text-lg">{formatPrice(pet.price)}</p>
            <h3 className="mt-0.5 line-clamp-2 text-sm font-semibold leading-snug text-gray-800 sm:line-clamp-1 sm:text-base">{pet.title}</h3>
            <p className="mt-0.5 hidden line-clamp-1 text-sm text-gray-500 sm:block">
              {pet.breed} · {formatAge(pet.age)}{['MALE', 'FEMALE'].includes(pet.gender) && <span title={genderOf(pet.gender)?.label}> · {genderOf(pet.gender)?.symbol}</span>}
            </p>
            <div className="mt-auto flex items-center justify-between gap-2 pt-2 text-[11px] text-gray-400 sm:pt-3 sm:text-xs">
              <span className="flex min-w-0 items-center gap-1">
                <MapPin size={13} className="shrink-0" />
                <span className="truncate">{pet.location}</span>
              </span>
              <span className="hidden shrink-0 sm:inline">{timeAgo(pet.createdAt)}</span>
            </div>
          </Link>

          {/* Flip the card to see health & personality */}
          <button
            type="button"
            tabIndex={frontFocus}
            onClick={() => setFlipped(true)}
            aria-label={`Quick look at ${pet.title}'s health and personality`}
            title="Quick look"
            className="absolute bottom-4 right-3 hidden h-8 w-8 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:scale-110 hover:bg-brand-100 sm:grid"
          >
            <Sparkles size={15} />
          </button>
        </article>

        {/* Back */}
        <CardBack pet={pet} visible={flipped} onFlipBack={() => setFlipped(false)} />
      </div>
    </Tilt>
  );
}

export function PetCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white">
      <div className="aspect-[4/3] animate-pulse bg-gray-100" />
      <div className="space-y-2 p-3 sm:p-4">
        <div className="h-5 w-24 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-gray-100" />
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
      </div>
    </div>
  );
}
