import { useRef } from 'react';
import { Search, X } from 'lucide-react';

// Text field used by every search bar: icon on the left, a clear (✕) button
// when there's text, and the phone keyboard shows a "Search" key.
export default function SearchField({
  value,
  onChange,
  placeholder = 'Search breeds, pets, cities...',
  label = 'Search pets',
  icon: Icon = Search,
  className = '',
  inputClassName = '',
  rightSlot = null
}) {
  const inputRef = useRef(null);

  const clear = () => {
    onChange('');
    inputRef.current?.focus();
  };

  return (
    <label className={`relative flex items-center ${className}`}>
      <span className="sr-only">{label}</span>
      <Icon size={18} className="pointer-events-none absolute left-3.5 text-gray-400" aria-hidden="true" />
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className={`w-full min-w-0 bg-transparent pl-10 text-ink outline-none placeholder:text-gray-400 ${inputClassName}`}
      />
      {value && (
        <button
          type="button"
          onClick={clear}
          aria-label="Clear search"
          className={`absolute grid h-7 w-7 place-items-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600 ${rightSlot ? 'right-12' : 'right-2'}`}
        >
          <X size={16} />
        </button>
      )}
      {rightSlot}
    </label>
  );
}
