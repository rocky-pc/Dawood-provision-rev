interface StatusBadgeProps {
    status: string;
    label?: string;
}

const BADGE_STYLES: Record<string, { classes: string; dot: string; text: string }> = {
    pending: { classes: 'bg-amber-50 text-amber-800 ring-amber-600/20', dot: 'bg-amber-500', text: 'Pending' },
    confirmed: { classes: 'bg-sky-50 text-sky-800 ring-sky-600/20', dot: 'bg-sky-500', text: 'Confirmed' },
    accepted: { classes: 'bg-cyan-50 text-cyan-800 ring-cyan-600/20', dot: 'bg-cyan-500', text: 'Accepted' },
    processing: { classes: 'bg-violet-50 text-violet-800 ring-violet-600/20', dot: 'bg-violet-500', text: 'Processing' },
    handover: { classes: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20', dot: 'bg-indigo-500', text: 'Handover' },
    picked_up: { classes: 'bg-orange-50 text-orange-800 ring-orange-600/20', dot: 'bg-orange-500', text: 'Out for Delivery' },
    delivered: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20', dot: 'bg-emerald-500', text: 'Delivered' },
    canceled: { classes: 'bg-rose-50 text-rose-800 ring-rose-600/20', dot: 'bg-rose-500', text: 'Canceled' },
    failed: { classes: 'bg-red-50 text-red-800 ring-red-600/20', dot: 'bg-red-500', text: 'Payment Failed' },
    refund_requested: { classes: 'bg-amber-100 text-amber-900 ring-amber-700/25', dot: 'bg-amber-600', text: 'Refund Requested' },
    refunded: { classes: 'bg-slate-100 text-slate-700 ring-slate-500/20', dot: 'bg-slate-500', text: 'Refunded' },
    refund_request_canceled: { classes: 'bg-slate-100 text-slate-700 ring-slate-500/20', dot: 'bg-slate-400', text: 'Refund Canceled' },
    returned: { classes: 'bg-rose-50 text-rose-800 ring-rose-600/20', dot: 'bg-rose-500', text: 'Returned' },
    approved: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20', dot: 'bg-emerald-500', text: 'Approved' },
    denied: { classes: 'bg-rose-50 text-rose-800 ring-rose-600/20', dot: 'bg-rose-500', text: 'Denied' },
    online: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-600/25', dot: 'bg-emerald-500', text: 'Online' },
    offline: { classes: 'bg-slate-100 text-slate-600 ring-slate-500/20', dot: 'bg-slate-400', text: 'Offline' },
    paid: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20', dot: 'bg-emerald-500', text: 'Paid' },
    unpaid: { classes: 'bg-amber-50 text-amber-800 ring-amber-600/20', dot: 'bg-amber-500', text: 'Unpaid' },
    completed: { classes: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20', dot: 'bg-emerald-500', text: 'Completed' },
    partially_completed: { classes: 'bg-sky-50 text-sky-800 ring-sky-600/20', dot: 'bg-sky-500', text: 'Partially Completed' },
};

export function StatusBadge({ status, label }: StatusBadgeProps) {
    const key = status.toLowerCase();
    const style = BADGE_STYLES[key] ?? {
        classes: 'bg-slate-100 text-slate-700 ring-slate-500/20',
        dot: 'bg-slate-400',
        text: status,
    };

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${style.classes}`}>
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {label ?? style.text}
        </span>
    );
}
