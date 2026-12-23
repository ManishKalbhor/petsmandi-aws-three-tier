import { Check } from 'lucide-react';

const STEPS = ['Requested', 'Accepted', 'Paid', 'Confirmed', 'Received'];

// Which step an order is on (0-4), 5 when completed, or -1 if it ended without completing.
export function orderStep(t) {
  if (['REJECTED', 'CANCELLED'].includes(t.status) || t.orderStatus === 'CANCELLED') return -1;
  if (t.orderStatus === 'COMPLETED') return 5;
  if (t.orderStatus === 'SELLER_CONFIRMED') return 3;
  if (t.paymentStatus === 'PAYMENT_CONFIRMED') return 2;
  if (t.status === 'APPROVED') return 1;
  return 0;
}

// A plain-language "what happens next", from the viewer's side.
function nextStep(t, role) {
  if (t.paymentReconciliationStatus === 'REVIEW_REQUIRED' || t.paymentStatus === 'PAYMENT_NOT_VERIFIED') {
    return 'The payment is being checked by PetsMandi support.';
  }
  const step = orderStep(t);
  const buyer = role === 'buyer';
  switch (step) {
    case 0: return buyer ? 'Waiting for the seller to accept your request.' : 'Next: accept or decline this request.';
    case 1:
      if (t.paymentStatus === 'PAYMENT_IN_PROGRESS') return buyer ? 'Payment started. If it didn\'t finish, you can try again.' : 'The buyer has started paying.';
      return buyer ? 'Next: pay securely to reserve your pet.' : 'Waiting for the buyer to pay.';
    case 2: return buyer ? 'Payment received. Waiting for the seller to confirm.' : 'Next: confirm the order and arrange the handover.';
    case 3: return buyer ? 'Next: tap "I received the pet" once it\'s with you.' : 'Waiting for the buyer to confirm they received the pet.';
    case 5: return buyer ? 'All done. Enjoy your new friend! 🐾' : 'Order completed.';
    default: return '';
  }
}

export default function OrderProgress({ transaction, role = 'buyer' }) {
  const step = orderStep(transaction);
  if (step < 0) return null;
  const hint = nextStep(transaction, role);

  return (
    <div className="space-y-2.5">
      {/* Five equal columns; each line runs from one circle's centre to the next. */}
      <ol className="grid grid-cols-5" aria-label="Order progress">
        {STEPS.map((label, index) => {
          const done = index < step;
          const current = index === step;
          return (
            <li key={label} className="relative flex flex-col items-center gap-1">
              {index < STEPS.length - 1 && (
                <span aria-hidden="true" className={`absolute left-1/2 top-3 h-0.5 w-full ${index < step ? 'bg-brand-500' : 'bg-gray-200'}`} />
              )}
              <span
                aria-current={current ? 'step' : undefined}
                className={`relative z-10 grid h-6 w-6 place-items-center rounded-full text-[10px] font-bold ${
                  done ? 'bg-brand-600 text-white' : current ? 'bg-accent-500 text-white ring-4 ring-accent-100' : 'bg-gray-100 text-gray-400'
                }`}
              >
                {done ? <Check size={13} strokeWidth={3} /> : index + 1}
              </span>
              <span className={`text-center text-[10px] font-semibold leading-tight sm:text-[11px] ${done || current ? 'text-ink' : 'text-gray-400'}`}>{label}</span>
            </li>
          );
        })}
      </ol>
      {hint && <p className="text-xs font-medium text-gray-600">{hint}</p>}
    </div>
  );
}
