import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

const ToastContext = createContext(() => {});

const STYLES = {
  success: { icon: CheckCircle2, cls: 'border-emerald-200 text-emerald-800', iconCls: 'text-emerald-600' },
  error: { icon: AlertCircle, cls: 'border-red-200 text-red-700', iconCls: 'text-red-600' },
  info: { icon: Info, cls: 'border-gray-200 text-ink', iconCls: 'text-brand-600' }
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(0);

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback((message, type = 'info') => {
    const id = ++nextId.current;
    setToasts((current) => [...current.slice(-2), { id, message, type }]);
    window.setTimeout(() => dismiss(id), 4500);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 md:bottom-4 flex flex-col items-center gap-2 px-4" aria-live="polite">
        {toasts.map(({ id, message, type }) => {
          const { icon: Icon, cls, iconCls } = STYLES[type] || STYLES.info;
          return (
            <div key={id} role="status" className={`animate-toast-in pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-white px-4 py-3 text-sm shadow-lift ${cls}`}>
              <Icon size={18} className={`mt-0.5 shrink-0 ${iconCls}`} />
              <p className="flex-1">{message}</p>
              <button type="button" onClick={() => dismiss(id)} aria-label="Dismiss" className="text-gray-400 hover:text-gray-600">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

// Usage: const toast = useToast(); toast('Saved', 'success');
export function useToast() {
  return useContext(ToastContext);
}
