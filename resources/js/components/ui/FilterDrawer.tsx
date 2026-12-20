import { useEffect, type ReactNode } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';

export interface FilterDrawerProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title?: string;
    activeCount?: number;
    onApply: () => void;
    onReset: () => void;
    children: ReactNode;
}

export function FilterDrawer({
    open,
    onOpenChange,
    title = 'Filters',
    onApply,
    onReset,
    children,
}: FilterDrawerProps) {
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && open) {
                onOpenChange(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onOpenChange]);

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
            <div className="flex h-full w-full max-w-[400px] flex-col bg-white shadow-2xl border-l border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4 text-teal-700" />
                        <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        aria-label="Close filters"
                        className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-4">{children}</div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-4 bg-slate-50">
                    <button
                        type="button"
                        onClick={() => {
                            onReset();
                            onOpenChange(false);
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        Reset
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            onApply();
                            onOpenChange(false);
                        }}
                        className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-medium text-white hover:bg-teal-800"
                    >
                        Apply Filters
                    </button>
                </div>
            </div>
        </div>
    );
}
