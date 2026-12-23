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
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35">
            <div className="flex h-full w-full max-w-[400px] flex-col border-l border-[#e9ecf1] bg-white shadow-2xl">
                <div className="flex items-center justify-between border-b border-[#e9ecf1] px-5 py-4">
                    <div className="flex items-center gap-2">
                        <SlidersHorizontal className="h-4 w-4 text-[#107980]" />
                        <h2 className="text-sm font-semibold text-[#334257]">{title}</h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => onOpenChange(false)}
                        aria-label="Close filters"
                        className="rounded-lg p-1 text-[#7a879b] hover:bg-[#f0f3f1] hover:text-[#334257]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto p-5">{children}</div>

                <div className="flex items-center justify-between gap-2 border-t border-[#e9ecf1] bg-[#f7f9fb] px-5 py-4">
                    <button
                        type="button"
                        onClick={() => {
                            onReset();
                            onOpenChange(false);
                        }}
                        className="rounded-[10px] border border-[#e9ecf1] bg-white px-4 py-2 text-sm font-medium text-[#334257] hover:bg-[#f0f3f1]"
                    >
                        Reset
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            onApply();
                            onOpenChange(false);
                        }}
                        className="rounded-[10px] bg-[#107980] px-5 py-2 text-sm font-semibold text-white hover:bg-[#006161]"
                    >
                        Apply Filters
                    </button>
                </div>
            </div>
        </div>
    );
}
