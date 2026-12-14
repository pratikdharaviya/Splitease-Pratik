import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useCallback, useState, type ReactNode } from 'react';
import { ToastContext, type ToastVariant } from './useToast';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

let counter = 0;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: number) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'success') => {
      counter += 1;
      const id = counter;
      setItems((prev) => [...prev.slice(-2), { id, message, variant }]);
      window.setTimeout(() => dismiss(id), 3500);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
      >
        {items.map((item) => (
          <div
            key={item.id}
            className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-md border border-border bg-surface px-3.5 py-2.5 text-sm text-ink shadow-sm"
          >
            {item.variant === 'success' && (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-positive" />
            )}
            {item.variant === 'error' && <AlertCircle className="h-4 w-4 shrink-0 text-negative" />}
            <span className="leading-snug">{item.message}</span>
            <button
              type="button"
              onClick={() => dismiss(item.id)}
              className="ml-1 text-muted transition-colors hover:text-ink"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
