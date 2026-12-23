import { Link } from 'react-router-dom';
import { PawPrint } from 'lucide-react';

export default function Logo({ light = false, className = '' }) {
  return (
    <Link to="/" className={`inline-flex items-center gap-2 ${className}`} aria-label="PetsMandi home">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
        <PawPrint size={20} />
      </span>
      <span className={`text-xl font-extrabold tracking-tight ${light ? 'text-white' : 'text-ink'}`}>
        Pets<span className={light ? 'text-accent-200' : 'text-brand-600'}>Mandi</span>
      </span>
    </Link>
  );
}
