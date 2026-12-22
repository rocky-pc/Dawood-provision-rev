import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    CalendarClock,
    Eye,
    FileText,
    Lock,
    Pill,
    Repeat,
    Store as StoreIcon,
    Unlock,
    User,
    X,
    XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';

interface RepeatOccurrence {
    id: number;
    display_id?: string | null;
    order_status: string;
    payment_status?: string | null;
    order_amount: number;
    schedule_at?: string | null;
    delivered?: string | null;
    canceled?: string | null;
    is_current?: boolean;
    is_locked?: boolean;
    repeat_locked?: boolean;
    has_open_earlier?: boolean;
    can_reschedule?: boolean;
    delivery_man?: { id: number; f_name?: string | null; l_name?: string | null } | null;
}

interface RepeatOrderDetail {
    id: number;
    display_id?: string | null;
    repeat_type?: string | null;
    order_status: string;
    payment_status?: string | null;
    payment_method?: string | null;
    order_amount: number;
    series_total?: number;
    created_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    store?: { id: number; name: string; phone?: string | null } | null;
    child_orders?: RepeatOccurrence[];
    details?: Array<{
        id: number;
        price: number;
        quantity: number;
        variant?: string | null;
        item?: { id: number; name: string; image_full_url?: string | null } | null;
    }>;
}

interface RepeatShowProps {
    order: RepeatOrderDetail;
    series?: RepeatOccurrence[];
    occurrences?: RepeatOccurrence[];
    currentOrderId?: number | null;
    cancelBlockReason?: string | null;
}

const FINISHED_STATUSES = ['delivered', 'canceled', 'failed', 'refunded', 'refund_requested', 'refund_request_canceled'];

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function RepeatShowContent({
    order,
    series,
    occurrences,
    currentOrderId,
    cancelBlockReason,
}: RepeatShowProps) {
    const toast = useToast();
    const rawOccurrences = occurrences ?? series ?? order.child_orders ?? [];

    // Compute sequential lock if backend did not explicitly attach it
    const computedOccurrences = rawOccurrences.map((occ, idx) => {
        const parentPending = order.order_status === 'pending';
        const hasEarlierOpen = rawOccurrences
            .slice(0, idx)
            .some((prev) => !FINISHED_STATUSES.includes(prev.order_status));
        const locked = occ.is_locked ?? occ.repeat_locked ?? occ.has_open_earlier ?? (parentPending || hasEarlierOpen);
        return { ...occ, _locked: Boolean(locked) };
    });

    const [cancelOpen, setCancelOpen] = useState(false);
    const [rescheduleTarget, setRescheduleTarget] = useState<(RepeatOccurrence & { _locked: boolean }) | null>(null);
    const [scheduleAt, setScheduleAt] = useState('');
    const [rescheduling, setRescheduling] = useState(false);

    const openReschedule = (occ: RepeatOccurrence & { _locked: boolean }) => {
        setRescheduleTarget(occ);
        const dt = occ.schedule_at ? occ.schedule_at.slice(0, 16).replace(' ', 'T') : '';
        setScheduleAt(dt);
    };

    const submitReschedule = async (e: FormEvent) => {
        e.preventDefault();
        if (!rescheduleTarget || !scheduleAt) return;
        setRescheduling(true);
        try {
            await axios.post(`/admin/order/repeat/${rescheduleTarget.id}/reschedule`, {
                schedule_at: scheduleAt.replace('T', ' '),
            });
            toast.success('Occurrence rescheduled');
            setRescheduleTarget(null);
            router.reload();
        } catch (err) {
            toast.error('Reschedule failed', extractAxiosError(err, 'Unable to reschedule repeat order.'));
        } finally {
            setRescheduling(false);
        }
    };

    const columns: ColumnDef<RepeatOccurrence & { _locked: boolean }>[] = [
        {
            id: 'occurrence',
            header: 'Occurrence',
            accessor: (occ) => (
                <div className="flex items-center gap-2">
                    <Link
                        href={`/admin/order/details/${occ.id}`}
                        className="font-mono font-semibold text-teal-700 hover:underline"
                    >
                        #{occ.display_id || occ.id}
                    </Link>
                    {(occ.is_current || currentOrderId === occ.id) && (
                        <span className="rounded bg-teal-50 px-2 py-0.5 text-[10px] font-semibold text-teal-800">
                            Current
                        </span>
                    )}
                </div>
            ),
        },
        {
            id: 'schedule_at',
            header: 'Scheduled Date',
            accessor: (occ) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-900">{formatDateTime(occ.schedule_at)}</p>
                    {occ.delivered && <p className="text-[11px] text-emerald-700">Delivered: {formatDateTime(occ.delivered)}</p>}
                </div>
            ),
        },
        {
            id: 'lock',
            header: 'Sequential Lock',
            accessor: (occ) =>
                FINISHED_STATUSES.includes(occ.order_status) ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                        Completed
                    </span>
                ) : occ._locked ? (
                    <span
                        title="Blocked until parent confirmation and all earlier occurrences finish"
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20"
                    >
                        <Lock className="h-3 w-3" />
                        Sequentially Locked
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 ring-1 ring-inset ring-emerald-600/20">
                        <Unlock className="h-3 w-3" />
                        Active / Unlocked
                    </span>
                ),
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (occ) => (
                <div className="text-right">
                    <p className="font-semibold tabular-nums">{formatCurrency(occ.order_amount)}</p>
                    {occ.payment_status && <StatusBadge status={occ.payment_status} />}
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (occ) => <StatusBadge status={occ.order_status} />,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (occ) => {
                const isFinished = FINISHED_STATUSES.includes(occ.order_status);
                return (
                    <div className="inline-flex items-center gap-1.5">
                        {!isFinished && (
                            <button
                                type="button"
                                onClick={() => openReschedule(occ)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                                <CalendarClock className="h-3.5 w-3.5" />
                                Reschedule
                            </button>
                        )}
                        <Link
                            href={`/admin/order/details/${occ.id}`}
                            title="Open Occurrence"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                );
            },
        },
    ];

    const seriesTotal =
        order.series_total ?? computedOccurrences.reduce((acc, occ) => acc + Number(occ.order_amount ?? 0), 0);

    return (
        <div className="space-y-5">
            {/* Series Summary Header */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-2.5 py-0.5 text-xs font-semibold text-violet-800">
                            <Repeat className="h-3.5 w-3.5" />
                            {order.repeat_type ?? 'Repeat'} Pharmacy Series
                        </span>
                        <StatusBadge status={order.order_status} />
                    </div>
                    <p className="text-lg font-bold tabular-nums text-slate-900">
                        Series Total: {formatCurrency(seriesTotal)}
                    </p>
                    <p className="text-xs text-slate-500">
                        {computedOccurrences.length} scheduled occurrence(s) · Created {formatDateTime(order.created_at)}
                    </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-1.5 text-xs">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-teal-700" />
                        Customer
                    </p>
                    {order.customer ? (
                        <>
                            <Link
                                href={`/admin/users/customer/view/${order.customer.id}`}
                                className="font-semibold text-teal-700 hover:underline block"
                            >
                                {order.customer.f_name} {order.customer.l_name ?? ''}
                            </Link>
                            <p className="text-slate-500">{order.customer.phone ?? '—'}</p>
                        </>
                    ) : (
                        <p className="text-slate-400">—</p>
                    )}
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-1.5 text-xs">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                        <StoreIcon className="h-3.5 w-3.5 text-teal-700" />
                        Pharmacy Store
                    </p>
                    {order.store ? (
                        <>
                            <Link
                                href={`/admin/store/view/${order.store.id}`}
                                className="font-semibold text-teal-700 hover:underline block"
                            >
                                {order.store.name}
                            </Link>
                            <p className="text-slate-500">{order.store.phone ?? '—'}</p>
                        </>
                    ) : (
                        <p className="text-slate-400">—</p>
                    )}
                </div>
            </div>

            {/* Sequential Lock Explanation */}
            <div className="rounded-xl border border-cyan-200 bg-cyan-50/70 px-4 py-3 text-xs text-cyan-950 flex items-center gap-2.5">
                <Pill className="h-4 w-4 text-cyan-700 shrink-0" />
                <span>
                    Pharmacy Repeat Orders enforce sequential execution: future occurrences remain locked until the parent order is confirmed and every earlier occurrence is finished.
                </span>
            </div>

            {/* Occurrences Table */}
            <DataTable
                columns={columns}
                data={computedOccurrences}
                emptyState={{
                    icon: <Repeat className="h-8 w-8" />,
                    title: 'No occurrences found in this repeat series',
                }}
            />

            {/* Series Items */}
            {(order.details?.length ?? 0) > 0 && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h3 className="text-sm font-semibold text-slate-900 mb-3">Prescribed / Recurring Items</h3>
                    <div className="divide-y divide-slate-100">
                        {order.details!.map((line) => (
                            <div key={line.id} className="flex items-center justify-between py-2.5 text-xs">
                                <div>
                                    <p className="font-semibold text-slate-900">{line.item?.name ?? `Item #${line.id}`}</p>
                                    {line.variant && <p className="text-slate-500">Variant: {line.variant}</p>}
                                </div>
                                <div className="text-right tabular-nums">
                                    <span className="text-slate-500">
                                        {line.quantity} × {formatCurrency(line.price)} ={' '}
                                    </span>
                                    <strong className="text-slate-900">{formatCurrency(line.quantity * line.price)}</strong>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* Cancel Series Action */}
            {!FINISHED_STATUSES.includes(order.order_status) && (
                <div className="flex items-center justify-end gap-3">
                    {cancelBlockReason && (
                        <span className="text-xs font-medium text-amber-700">{cancelBlockReason}</span>
                    )}
                    <button
                        type="button"
                        disabled={Boolean(cancelBlockReason)}
                        onClick={() => setCancelOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                    >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Remaining Series
                    </button>
                </div>
            )}

            {/* Reschedule Occurrence Modal */}
            {rescheduleTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={submitReschedule}
                        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Reschedule Occurrence #{rescheduleTarget.display_id || rescheduleTarget.id}
                            </h3>
                            <button type="button" onClick={() => setRescheduleTarget(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <FormField name="schedule_at" label="New Delivery Date & Time" required>
                            <input
                                id="schedule_at"
                                type="datetime-local"
                                required
                                value={scheduleAt}
                                onChange={(e) => setScheduleAt(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRescheduleTarget(null)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={rescheduling}
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {rescheduling ? 'Rescheduling...' : 'Save Schedule'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Cancel Series Modal */}
            <ConfirmModal
                open={cancelOpen}
                onOpenChange={setCancelOpen}
                title="Cancel Repeat Order Series"
                description={`Cancel remaining open occurrences in repeat series #${order.display_id || order.id}?`}
                confirmLabel="Cancel Series"
                tone="danger"
                requireReason
                reasonLabel="Cancellation Reason"
                onConfirm={async (reason) => {
                    try {
                        await axios.post(`/admin/order/repeat/${order.id}/cancel`, { reason });
                        toast.success('Repeat order series canceled');
                        router.reload();
                    } catch (err) {
                        toast.error('Cancel failed', extractAxiosError(err, 'Unable to cancel repeat series.'));
                    }
                }}
            />
        </div>
    );
}

export default function RepeatShow(props: RepeatShowProps) {
    const { order } = props;
    return (
        <AdminShell
            title={`Repeat Order Series #${order.display_id || order.id}`}
            subtitle={`Pharmacy recurring schedule management (${order.repeat_type ?? 'Repeat'}).`}
            actions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/admin/order/list/repeat"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Repeat Orders
                    </Link>
                    <a
                        href={`/admin/order/repeat/${order.id}/invoice`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                        <FileText className="h-3.5 w-3.5" />
                        Series Invoice
                    </a>
                </div>
            }
        >
            <Head title={`Repeat Series #${order.display_id || order.id}`} />
            <RepeatShowContent {...props} />
        </AdminShell>
    );
}
