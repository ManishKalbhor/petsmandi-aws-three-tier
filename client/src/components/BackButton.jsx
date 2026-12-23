import { useNavigate } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';

// Goes back one page. If the page was opened directly (no history in this
// tab, e.g. from a shared link), goes to `fallback` instead of leaving the site.
export default function BackButton({ className = '', fallback = '/', label = 'Back', onClick }) {
  const navigate = useNavigate();

  const goBack = () => {
    if (onClick) return onClick();
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate(fallback, { replace: true });
  };

  return (
    <button
      type="button"
      onClick={goBack}
      className={`-ml-2 inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-medium text-gray-500 transition hover:bg-gray-100 hover:text-ink ${className}`}
    >
      <ChevronLeft size={18} /> {label}
    </button>
  );
}
