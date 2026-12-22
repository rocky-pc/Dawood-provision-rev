import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    Download,
    Eye,
    Package,
    RotateCcw,
    Undo2,
    X,
    XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type ParcelStatusTab =
    | 'all'
    | 'pending'
    | 'accepted'
    | 'processing'
    | 'item_on_the_way'
    | 'delivered'
    | 'canceled'
    | 'returned'
    | 'failed';

interface ReceiverDetails {
    contact_person_name?: string | null;
    contact_person_number?: string | null;
    address?: string | null;
}

interface ParcelCancellationInfo {
    id: number;
    reason?: string | null;
    cancel_by?: string | null;
    note?: string | null;
    return_otp?: string | null;
    return_fee?: number;
    return_fee_payment_status?: string | null;
    return_date?: string | null;
    dm_penalty_fee?: number;
    is_refunded?: boolean;
    refund_amount?: number;
}

interface ParcelOrderRow {
    id: number;
    display_id?: string | null;
    order_status: string;
    payment_status?: string | null;
    charge_payer?: 'sender' | 'receiver' | string | null;
    order_amount: number;
    delivery_charge?: number;
    distance?: number;
    created_at?: string | null;
    schedule_at?: string | null;
    receiver_details?: ReceiverDetails | string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    delivery_man?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    parcel_category?: { id: number; name: string } | null;
    weight?: { id: number; name: string } | null;
    dimension?: { id: number; name: string } | null;
    parcel_cancellation?: ParcelCancellationInfo | null;
    parcelCancellation?: ParcelCancellationInfo | null;
}

interface CancelReasonOption {
    id: number;
    reason: string;
    user_type?: string;
    cancellation_type?: string;
}

interface ParcelOrdersProps {
    orders: Paginated<ParcelOrderRow> | ParcelOrderRow[];
    status?: string;
    cancellationReasons?: CancelReasonOption[];
    filters?: {
        search?: string;
        payment_status?: string;
        payment_by?: string;
    };
}

const TABS: Array<{ key: ParcelStatusTab; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'processing', label: 'Processing' },
    { key: 'item_on_the_way', label: 'Out for Delivery' },
    { key: 'delivered', label: 'Delivered' },
    { key: 'canceled', label: 'Canceled' },
    { key: 'returned', label: 'Returned' },
    { key: 'failed', label: 'Failed' },
];

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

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

function parseReceiver(raw: ReceiverDetails | string | null | undefined): ReceiverDetails {
    if (!raw) return {};
    if (typeof raw !== 'string') return raw;
    try {
        return JSON.parse(raw) as ReceiverDetails;
    } catch {
        return {};
    }
}

function ParcelOrdersContent({ orders, status = 'all', cancellationReasons = [], filters }: ParcelOrdersProps) {
    const toast = useToast();
    const activeTab = (TABS.some((t) => t.key === status) ? status : 'all') as ParcelStatusTab;
    const rows = unwrapRows(orders);
    const pagination = !Array.isArray(orders) ? orders : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [paymentStatus, setPaymentStatus] = useState(filters?.payment_status ?? '');
    const [chargePayer, setChargePayer] = useState(filters?.payment_by ?? '');

    // Cancel Parcel Modal
    const [cancelTarget, setCancelTarget] = useState<ParcelOrderRow | null>(null);
    const [cancelBy, setCancelBy] = useState<'customer' | 'deliveryman' | 'admin'>('admin');
    const [cancelReason, setCancelReason] = useState('');
    const [cancelNote, setCancelNote] = useState('');
    const [canceling, setCanceling] = useState(false);

    // Settle Return & Refund Modal
    const [settleTarget, setSettleTarget] = useState<ParcelOrderRow | null>(null);
    const [refundAmount, setRefundAmount] = useState('');
    const [settling, setSettling] = useState(false);

    const applyFilter = (next: {
        tab?: ParcelStatusTab;
        search?: string;
        payment_status?: string;
        payment_by?: string;
        page?: number;
    }) => {
        const targetTab = next.tab ?? activeTab;
        router.get(
            `/admin/parcel/orders/${targetTab}`,
            {
                search: (next.search ?? search) || undefined,
                payment_status: (next.payment_status ?? paymentStatus) || undefined,
                payment_by: (next.payment_by ?? chargePayer) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const submitCancelParcel = async (e: FormEvent) => {
        e.preventDefault();
        if (!cancelTarget) return;
        if (!cancelReason.trim() && !cancelNote.trim()) {
            toast.error('Reason required', 'Select a cancellation reason or enter a note.');
            return;
        }
        setCanceling(true);
        try {
            await axios.put('/admin/order/cancel-parcel', {
                order_id: cancelTarget.id,
                delivery_cancelled_by: cancelBy,
                reason: cancelReason || undefined,
                note: cancelNote.trim() || undefined,
            });
            toast.success('Parcel order canceled');
            setCancelTarget(null);
            setCancelReason('');
            setCancelNote('');
            router.reload();
        } catch (err) {
            toast.error('Cancel failed', extractAxiosError(err, 'Unable to cancel parcel order.'));
        } finally {
            setCanceling(false);
        }
    };

    const handleSettleReturn = async () => {
        if (!settleTarget) return;
        setSettling(true);
        try {
            await axios.get('/admin/order/parcel-return', {
                params: { id: settleTarget.id, order_status: 'returned' },
            });
            toast.success('Parcel return settled');
            setSettleTarget(null);
            router.reload();
        } catch (err) {
            toast.error('Settle failed', extractAxiosError(err, 'Unable to settle parcel return.'));
        } finally {
            setSettling(false);
        }
    };

    const handleRefundParcel = async (e: FormEvent) => {
        e.preventDefault();
        if (!settleTarget) return;
        setSettling(true);
        try {
            await axios.put('/admin/order/parcel-refund', {
                id: settleTarget.id,
                refund_amount: refundAmount ? Number(refundAmount) : settleTarget.order_amount,
            });
            toast.success('Parcel refund recorded');
            setSettleTarget(null);
            router.reload();
        } catch (err) {
            toast.error('Refund failed', extractAxiosError(err, 'Unable to refund parcel order.'));
        } finally {
            setSettling(false);
        }
    };

    const columns: ColumnDef<ParcelOrderRow>[] = [
        {
            id: 'id',
            header: 'Parcel ID',
            accessor: (o) => (
                <div>
                    <Link href={`/admin/order/details/${o.id}`} className="font-mono font-semibold text-teal-700 hover:underline">
                        #{o.display_id || o.id}
                    </Link>
                    <p className="text-[11px] text-slate-500">{formatDateTime(o.created_at)}</p>
                </div>
            ),
        },
        {
            id: 'sender',
            header: 'Sender & Receiver',
            accessor: (o) => {
                const receiver = parseReceiver(o.receiver_details);
                return (
                    <div className="text-xs space-y-0.5">
                        <p className="font-semibold text-slate-900">
                            From: {o.customer ? `${o.customer.f_name ?? ''} ${o.customer.l_name ?? ''}` : 'Guest'}
                        </p>
                        <p className="text-slate-500">
                            To: {receiver.contact_person_name ?? '—'} ({receiver.contact_person_number ?? '—'})
                        </p>
                    </div>
                );
            },
        },
        {
            id: 'category',
            header: 'Category & Tier',
            accessor: (o) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{o.parcel_category?.name ?? '—'}</p>
                    {(o.weight || o.dimension) && (
                        <p className="text-[11px] text-slate-500">
                            {[o.weight?.name, o.dimension?.name].filter(Boolean).join(' · ')}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'amount',
            header: 'Amount & Payer',
            align: 'right',
            accessor: (o) => (
                <div className="text-right">
                    <p className="font-semibold tabular-nums text-slate-900">{formatCurrency(o.order_amount)}</p>
                    <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <StatusBadge status={o.payment_status ?? 'unpaid'} />
                        {o.charge_payer && (
                            <span className="text-[10px] uppercase text-slate-500">{o.charge_payer}</span>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (o) => <StatusBadge status={o.order_status} />,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (o) => {
                const canCancel = !['delivered', 'canceled', 'returned', 'failed'].includes(o.order_status);
                const canSettle = o.order_status === 'canceled';
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <Link
                            href={`/admin/order/details/${o.id}`}
                            title="View Details"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </Link>
                        {canCancel && (
                            <button
                                type="button"
                                onClick={() => setCancelTarget(o)}
                                title="Cancel Parcel"
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                            </button>
                        )}
                        {canSettle && (
                            <button
                                type="button"
                                onClick={() => {
                                    setSettleTarget(o);
                                    setRefundAmount(String(o.order_amount ?? 0));
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
                            >
                                <Undo2 className="h-3.5 w-3.5" />
                                Settle Return
                            </button>
                        )}
                    </div>
                );
            },
        },
    ];

    const cancelInfo = settleTarget ? settleTarget.parcel_cancellation ?? settleTarget.parcelCancellation : null;

    return (
        <div className="space-y-5">
            {/* Status Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
                {TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => applyFilter({ tab: tab.key, page: 1 })}
                            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                    ? 'bg-teal-700 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search parcel ID, sender, receiver...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilter({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={paymentStatus}
                            onChange={(e) => {
                                setPaymentStatus(e.target.value);
                                applyFilter({ payment_status: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                            <option value="">All Payments</option>
                            <option value="paid">Paid</option>
                            <option value="unpaid">Unpaid</option>
                        </select>
                        <select
                            value={chargePayer}
                            onChange={(e) => {
                                setChargePayer(e.target.value);
                                applyFilter({ payment_by: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                            <option value="">All Charge Payers</option>
                            <option value="sender">Sender Pays</option>
                            <option value="receiver">Receiver Pays</option>
                        </select>
                        <a
                            href={`/admin/parcel/orders/export/${activeTab}/csv`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            CSV
                        </a>
                        <a
                            href={`/admin/parcel/orders/export/${activeTab}/excel`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Excel
                        </a>
                    </div>
                }
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (page) => applyFilter({ page }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Package className="h-8 w-8" />,
                    title: 'No parcel orders found',
                    description: 'Parcel deliveries matching the active status and filters will appear here.',
                }}
            />

            {/* Cancel Parcel Modal */}
            {cancelTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={submitCancelParcel}
                        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Cancel Parcel #{cancelTarget.display_id || cancelTarget.id}
                            </h3>
                            <button type="button" onClick={() => setCancelTarget(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <FormField name="delivery_cancelled_by" label="Cancelled On Behalf Of" required>
                            <select
                                id="delivery_cancelled_by"
                                value={cancelBy}
                                onChange={(e) => setCancelBy(e.target.value as 'customer' | 'deliveryman' | 'admin')}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            >
                                <option value="admin">Admin</option>
                                <option value="customer">Customer (Sender)</option>
                                <option value="deliveryman">Deliveryman</option>
                            </select>
                        </FormField>

                        {cancellationReasons.length > 0 && (
                            <FormField name="cancel_reason" label="Cancellation Reason">
                                <select
                                    id="cancel_reason"
                                    value={cancelReason}
                                    onChange={(e) => setCancelReason(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                    <option value="">Select preset reason...</option>
                                    {cancellationReasons.map((r) => (
                                        <option key={r.id} value={r.reason}>
                                            {r.reason}
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                        )}

                        <FormField name="cancel_note" label="Admin Cancellation Note">
                            <textarea
                                id="cancel_note"
                                rows={3}
                                value={cancelNote}
                                onChange={(e) => setCancelNote(e.target.value)}
                                placeholder="Additional cancellation details..."
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setCancelTarget(null)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Close
                            </button>
                            <button
                                type="submit"
                                disabled={canceling}
                                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                            >
                                {canceling ? 'Canceling...' : 'Confirm Parcel Cancel'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Settle Return & Refund Modal */}
            {settleTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Settle Return / Refund — #{settleTarget.display_id || settleTarget.id}
                            </h3>
                            <button type="button" onClick={() => setSettleTarget(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Cancelled By</span>
                                <span className="font-semibold capitalize">{cancelInfo?.cancel_by?.replace(/_/g, ' ') ?? '—'}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Return Fee</span>
                                <span className="font-semibold tabular-nums">{formatCurrency(cancelInfo?.return_fee ?? 0)}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">DM Penalty Fee</span>
                                <span className="font-semibold tabular-nums">{formatCurrency(cancelInfo?.dm_penalty_fee ?? 0)}</span>
                            </div>
                            {cancelInfo?.return_otp && (
                                <div className="flex justify-between">
                                    <span className="text-slate-500">Return OTP</span>
                                    <span className="font-mono font-bold text-slate-900">{cancelInfo.return_otp}</span>
                                </div>
                            )}
                            {cancelInfo?.reason && (
                                <p className="pt-1 text-slate-600 border-t border-slate-200">Reason: {cancelInfo.reason}</p>
                            )}
                        </div>

                        <form onSubmit={handleRefundParcel} className="space-y-3 border-t border-slate-100 pt-3">
                            <FormField name="refund_amount" label="Customer Refund Amount (S$)">
                                <input
                                    id="refund_amount"
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={refundAmount}
                                    onChange={(e) => setRefundAmount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm tabular-nums"
                                />
                            </FormField>

                            <div className="flex flex-wrap items-center justify-end gap-2">
                                <button
                                    type="submit"
                                    disabled={settling || Boolean(cancelInfo?.is_refunded)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-teal-700 px-3.5 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    {cancelInfo?.is_refunded ? 'Already Refunded' : 'Issue Parcel Refund'}
                                </button>
                                <button
                                    type="button"
                                    disabled={settling}
                                    onClick={() => void handleSettleReturn()}
                                    className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-amber-600 disabled:opacity-50"
                                >
                                    <Undo2 className="h-3.5 w-3.5" />
                                    {settling ? 'Settling...' : 'Mark Parcel Returned'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function Orders(props: ParcelOrdersProps) {
    const activeStatus = props.status ?? 'all';
    return (
        <AdminShell
            title="Parcel Orders"
            subtitle={`Manage courier parcel bookings, cancellations, and return settlements (${activeStatus}).`}
        >
            <Head title={`Parcel Orders - ${activeStatus}`} />
            <ParcelOrdersContent {...props} />
        </AdminShell>
    );
}
