import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info, X, AlertTriangle } from 'lucide-react';
import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react';

export type ToastVariant = 'success' | 'error' | 'info' | 'warning';

export interface ToastItem {
  id: number;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  showToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_META: Record<
  ToastVariant,
  { icon: typeof CheckCircle2; ring: string; iconCls: string; bar: string }
> = {
  success: {
    icon: CheckCircle2,
    ring: 'border-[#9AC44B]/40 shadow-[0_18px_40px_-14px_rgba(154,196,75,0.28)]',
    iconCls: 'text-[#9AC44B]',
    bar: 'bg-[#9AC44B]',
  },
  info: {
    icon: Info,
    ring: 'border-[#5FA1CF]/40 shadow-[0_18px_40px_-14px_rgba(95,161,207,0.28)]',
    iconCls: 'text-[#5FA1CF]',
    bar: 'bg-[#5FA1CF]',
  },
  warning: {
    icon: AlertTriangle,
    ring: 'border-amber-400/40 shadow-[0_18px_40px_-14px_rgba(245,158,11,0.26)]',
    iconCls: 'text-amber-300',
    bar: 'bg-amber-400',
  },
  error: {
    icon: AlertCircle,
    ring: 'border-rose-400/45 shadow-[0_18px_40px_-14px_rgba(244,63,94,0.3)]',
    iconCls: 'text-rose-300',
    bar: 'bg-rose-400',
  },
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextIdRef = useRef(1);

  const dismissToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = nextIdRef.current++;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2.5 w-[calc(100vw-2rem)] max-w-sm pointer-events-none"
      >
        <AnimatePresence initial={false}>
          {toasts.map((toast) => {
            const meta = VARIANT_META[toast.variant];
            const Icon = meta.icon;
            return (
              <motion.div
                key={toast.id}
                layout
                initial={{ opacity: 0, y: 20, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 360, damping: 28 }}
                className={`pointer-events-auto relative overflow-hidden rounded-xl bg-[#0B1B11]/92 backdrop-blur-2xl border ${meta.ring} px-4 py-3 text-[#E5F1F9]`}
              >
                <div className={`absolute left-0 top-0 bottom-0 w-1 ${meta.bar}`} aria-hidden="true" />
                <div className="flex items-start gap-3 pl-1">
                  <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${meta.iconCls}`} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[#F8FCFF] leading-snug">
                      {toast.title}
                    </p>
                    {toast.description && (
                      <p className="text-xs text-[#E5F1F9]/70 mt-0.5 leading-relaxed">
                        {toast.description}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => dismissToast(toast.id)}
                    className="p-1 -m-1 text-[#E5F1F9]/45 hover:text-[#F8FCFF] cursor-pointer transition-colors"
                    aria-label="Dismiss notification"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
