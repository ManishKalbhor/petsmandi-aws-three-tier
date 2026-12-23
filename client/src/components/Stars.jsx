import { useState } from 'react';
import { Star } from 'lucide-react';

// Read-only star display, e.g. <Stars value={4.3} />
export default function Stars({ value = 0, size = 14, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-0.5 ${className}`} aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(1, value - (n - 1)));
        return (
          <span key={n} className="relative inline-block" style={{ width: size, height: size }}>
            <Star size={size} className="absolute inset-0 text-gray-300" />
            <span className="absolute inset-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <Star size={size} className="text-amber-400" fill="currentColor" />
            </span>
          </span>
        );
      })}
    </span>
  );
}

// Clickable 1-5 star picker for forms.
export function StarPicker({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const labels = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
  const shown = hover || value;

  return (
    <div className="flex items-center gap-3">
      <div className="flex" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`}
            onMouseEnter={() => setHover(n)} onClick={() => onChange(n)} className="p-0.5 transition hover:scale-110">
            <Star size={28} className={n <= shown ? 'text-amber-400' : 'text-gray-300'} fill={n <= shown ? 'currentColor' : 'none'} />
          </button>
        ))}
      </div>
      {shown > 0 && <span className="text-sm font-medium text-gray-600">{labels[shown]}</span>}
    </div>
  );
}
