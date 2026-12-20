import { useEffect, useState } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';

export interface ConfirmModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: 'danger' | 'warning' | 'primary';
    requireReason?: boolean;
    reasonLabel?: string;
    onConfirm: (reason?: string) => Promise<void> | void;
}

export function ConfirmModal({
    open,
    onOpenChange,
    title,
    description,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    tone = 'danger',
    requireReason = false,
    reasonLabel = 'Reason / Note',
    onConfirm,
}: ConfirmModalProps) {
    const [loading, setLoading] = useState(false);
    const [reason, setReason] = useState('');

    useEffect(() => {
        if (!open) {
            setReason('');
            setLoading(false);
        }
    }, [open]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && open && !loading) {
                onOpenChange(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, loading, onOpenChange]);

    if (!open) return null;

    const btnTone =
        tone === 'danger'
            ? 'bg-rose-600 hover:bg-rose-700 text-white'
            : tone === 'warning'
              ? 'bg-amber-500 hover:bg-amber-600 text-white'
              : 'bg-teal-700 hover:bg-teal-800 text-white';

    const handleConfirm = async () => {
        if (requireReason && reason.trim() === '') return;
        setLoading(true);
        try {
            await onConfirm(requireReason ? reason.trim() : undefined);
            onOpenChange(false);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div
            role="alertdialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
        >
            <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl border border-slate-200">
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
                            <AlertTriangle className="h-5 w-5" />
                        </div>
                        <h2 className="text-base font-semibold text-slate-900">{title}</h2>
                    </div>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => onOpenChange(false)}
                        className="text-slate-400 hover:text-slate-600"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <p className="mt-3 text-sm text-slate-600">{description}</p>

                {requireReason && (
                    <div className="mt-4">
                        <label className="block text-xs font-medium text-slate-700 mb-1">{reasonLabel}</label>
                        <textarea
                            rows={3}
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            placeholder="Enter details..."
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        />
                    </div>
                )}

                <div className="mt-6 flex items-center justify-end gap-2">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={() => onOpenChange(false)}
                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        disabled={loading || (requireReason && reason.trim() === '')}
                        onClick={handleConfirm}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 ${btnTone}`}
                    >
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
