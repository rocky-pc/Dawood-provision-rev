import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

interface ToastItem {
    id: number;
    tone: ToastTone;
    title: string;
    message?: string;
}

interface ToastContextValue {
    push: (tone: ToastTone, title: string, message?: string) => void;
    success: (title: string, message?: string) => void;
    error: (title: string, message?: string) => void;
    warning: (title: string, message?: string) => void;
    info: (title: string, message?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
    const [items, setItems] = useState<ToastItem[]>([]);

    const dismiss = useCallback((id: number) => {
        setItems((prev) => prev.filter((item) => item.id !== id));
    }, []);

    const push = useCallback(
        (tone: ToastTone, title: string, message?: string) => {
            const id = Date.now() + Math.floor(Math.random() * 1000);
            setItems((prev) => [...prev.slice(-3), { id, tone, title, message }]);
            window.setTimeout(() => dismiss(id), 4500);
        },
        [dismiss],
    );

    const value: ToastContextValue = {
        push,
        success: (t, m) => push('success', t, m),
        error: (t, m) => push('error', t, m),
        warning: (t, m) => push('warning', t, m),
        info: (t, m) => push('info', t, m),
    };

    const toneStyles: Record<ToastTone, { border: string; icon: ReactNode }> = {
        success: {
            border: 'border-emerald-200 bg-white text-slate-900',
            icon: <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />,
        },
        error: {
            border: 'border-rose-200 bg-white text-slate-900',
            icon: <XCircle className="h-5 w-5 text-rose-600 shrink-0" />,
        },
        warning: {
            border: 'border-amber-200 bg-white text-slate-900',
            icon: <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />,
        },
        info: {
            border: 'border-sky-200 bg-white text-slate-900',
            icon: <Info className="h-5 w-5 text-sky-600 shrink-0" />,
        },
    };

    return (
        <ToastContext.Provider value={value}>
            {children}
            <div
                aria-live="polite"
                className="fixed top-4 right-4 z-50 flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0"
            >
                {items.map((item) => (
                    <div
                        key={item.id}
                        className={`pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 shadow-lg ${toneStyles[item.tone].border}`}
                    >
                        {toneStyles[item.tone].icon}
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold leading-tight">{item.title}</p>
                            {item.message && <p className="mt-1 text-xs text-slate-600">{item.message}</p>}
                        </div>
                        <button
                            type="button"
                            onClick={() => dismiss(item.id)}
                            aria-label="Dismiss notification"
                            className="text-slate-400 hover:text-slate-600"
                        >
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}

export function useToast(): ToastContextValue {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        return {
            push: () => {},
            success: () => {},
            error: () => {},
            warning: () => {},
            info: () => {},
        };
    }
    return ctx;
}
