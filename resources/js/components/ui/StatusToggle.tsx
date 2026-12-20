import { useEffect, useState } from 'react';
import { useToast } from './ToastProvider';
import { ConfirmModal } from './ConfirmModal';

export interface StatusToggleProps {
    checked: boolean;
    label: string;
    disabled?: boolean;
    confirm?: { title: string; description: string; confirmLabel?: string };
    onToggle: (nextValue: boolean) => Promise<void>;
}

export function StatusToggle({ checked, label, disabled = false, confirm, onToggle }: StatusToggleProps) {
    const [optimistic, setOptimistic] = useState(checked);
    const [busy, setBusy] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const toast = useToast();

    useEffect(() => {
        setOptimistic(checked);
    }, [checked]);

    const executeToggle = async (next: boolean) => {
        setOptimistic(next);
        setBusy(true);
        try {
            await onToggle(next);
        } catch (err) {
            setOptimistic(!next);
            const message = err instanceof Error ? err.message : 'Unable to update status.';
            toast.error('Update rejected', message);
        } finally {
            setBusy(false);
        }
    };

    const handleClick = () => {
        if (disabled || busy) return;
        if (confirm) {
            setConfirmOpen(true);
            return;
        }
        void executeToggle(!optimistic);
    };

    return (
        <>
            <button
                type="button"
                role="switch"
                aria-checked={optimistic}
                aria-label={label}
                disabled={disabled || busy}
                onClick={handleClick}
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700 focus:ring-offset-1 disabled:opacity-50 ${
                    optimistic ? 'bg-teal-700' : 'bg-slate-300'
                }`}
            >
                <span
                    className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                        optimistic ? 'translate-x-4' : 'translate-x-0'
                    }`}
                />
            </button>

            {confirm && (
                <ConfirmModal
                    open={confirmOpen}
                    onOpenChange={setConfirmOpen}
                    title={confirm.title}
                    description={confirm.description}
                    confirmLabel={confirm.confirmLabel ?? 'Proceed'}
                    tone="warning"
                    onConfirm={() => executeToggle(!optimistic)}
                />
            )}
        </>
    );
}
