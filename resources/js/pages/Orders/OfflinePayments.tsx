import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    CheckCircle2,
    CreditCard,
    Eye,
    RefreshCw,
    X,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type OfflineStatusTab = 'all' | 'pending' | 'verified' | 'denied';

interface OfflinePaymentData {
    id?: number;
    status?: string;
    note?: string | null;
    customer_note?: string | null;
    payment_info?: Record<string, unknown> | string | null;
    method_fields?: Record<string, unknown> | string | null;
}

interface OfflineOrderRow {
    id: number;
    display_id?: string | null;
    order_amount: number;
    order_status: string;
    payment_status?: string | null;
    payment_method?: string | null;
    created_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    store?: { id: number; name: string } | null;
    offline_payments?: OfflinePaymentData | null;
    offline_payment?: OfflinePaymentData | null;
}

interface OfflinePaymentsProps {
    orders: Paginated<OfflineOrderRow> | OfflineOrderRow[];
    status?: string;
    filters?: {
        search?: string;
    };
}

const TABS: Array<{ key: OfflineStatusTab; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending Verification' },
    { key: 'verified', label: 'Verified' },
    { key: 'denied', label: 'Denied' },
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

function parseRecord(raw: Record<string, unknown> | string | null | undefined): Record<string, unknown> {
    if (!raw) return {};
    if (typeof raw !== 'string') return raw;
    try {
        const parsed = JSON.parse(raw);
        return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
    } catch {
        return {};
    }
}

function OfflinePaymentsContent({ orders, status = 'all', filters }: OfflinePaymentsProps) {
    const toast = useToast();
    const activeTab = (TABS.some((t) => t.key === status) ? status : 'all') as OfflineStatusTab;
    const rows = unwrapRows(orders);
    const pagination = !Array.isArray(orders) ? orders : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [inspectRow, setInspectRow] = useState<OfflineOrderRow | null>(null);
    const [verifyTarget, setVerifyTarget] = useState<OfflineOrderRow | null>(null);
    const [codTarget, setCodTarget] = useState<OfflineOrderRow | null>(null);
    const [denyTarget, setDenyTarget] = useState<OfflineOrderRow | null>(null);

    const applyFilter = (next: { tab?: OfflineStatusTab; search?: string; page?: number }) => {
        const targetTab = next.tab ?? activeTab;
        router.get(
            `/admin/order/offline/payment/list/${targetTab}`,
            {
                search: (next.search ?? search) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const getOffline = (row: OfflineOrderRow): OfflinePaymentData => row.offline_payments ?? row.offline_payment ?? {};

    const columns: ColumnDef<OfflineOrderRow>[] = [
        {
            id: 'order',
            header: 'Order',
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
            id: 'customer',
            header: 'Customer & Store',
            accessor: (o) => (
                <div className="text-xs">
                    <p className="font-semibold text-slate-900">
                        {o.customer ? `${o.customer.f_name ?? ''} ${o.customer.l_name ?? ''}` : 'Guest'}
                    </p>
                    <p className="text-slate-500">
                        {o.customer?.phone ?? '—'} · {o.store?.name ?? '—'}
                    </p>
                </div>
            ),
        },
        {
            id: 'method',
            header: 'Payment Method & Details',
            accessor: (o) => {
                const offline = getOffline(o);
                const info = parseRecord(offline.payment_info);
                const fields = parseRecord(offline.method_fields);
                const methodName = String(info.method_name ?? o.payment_method ?? 'Offline Transfer');
                const previewEntries = Object.entries({ ...info, ...fields })
                    .filter(([k]) => !['method_id', 'method_name'].includes(k))
                    .slice(0, 2);

                return (
                    <div className="text-xs space-y-0.5">
                        <p className="font-semibold text-slate-800">{methodName}</p>
                        {previewEntries.map(([k, v]) => (
                            <p key={k} className="text-[11px] text-slate-500 truncate max-w-xs">
                                <span className="capitalize">{k.replace(/_/g, ' ')}:</span> {String(v ?? '—')}
                            </p>
                        ))}
                    </div>
                );
            },
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (o) => (
                <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(o.order_amount)}</span>
            ),
        },
        {
            id: 'status',
            header: 'Verification',
            accessor: (o) => {
                const offline = getOffline(o);
                const st = offline.status ?? 'pending';
                return (
                    <div className="space-y-1">
                        <StatusBadge status={st} />
                        {offline.note && (
                            <p className="text-[11px] text-rose-600 max-w-[180px] truncate" title={offline.note}>
                                {offline.note}
                            </p>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (o) => {
                const offline = getOffline(o);
                const st = (offline.status ?? 'pending').toLowerCase();
                return (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                        <button
                            type="button"
                            onClick={() => setInspectRow(o)}
                            title="Inspect Submitted Info"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </button>
                        {st !== 'verified' && (
                            <button
                                type="button"
                                onClick={() => setVerifyTarget(o)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Verify
                            </button>
                        )}
                        {st !== 'verified' && (
                            <button
                                type="button"
                                onClick={() => setCodTarget(o)}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Switch to COD
                            </button>
                        )}
                        {st === 'pending' && (
                            <button
                                type="button"
                                onClick={() => setDenyTarget(o)}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                            >
                                <XCircle className="h-3.5 w-3.5" />
                                Deny
                            </button>
                        )}
                    </div>
                );
            },
        },
    ];

    const inspectedOffline = inspectRow ? getOffline(inspectRow) : null;
    const inspectedInfo = inspectedOffline ? parseRecord(inspectedOffline.payment_info) : {};
    const inspectedFields = inspectedOffline ? parseRecord(inspectedOffline.method_fields) : {};

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
                {TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => applyFilter({ tab: tab.key, page: 1 })}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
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
                    placeholder: 'Search order #, customer, reference...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilter({ search: val, page: 1 });
                    },
                }}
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
                    icon: <CreditCard className="h-8 w-8" />,
                    title: 'No offline payment requests',
                    description: 'Orders paid via manual bank transfer or PayNow will appear here for verification.',
                }}
            />

            {/* Inspect Modal */}
            {inspectRow && inspectedOffline && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Offline Payment Details — #{inspectRow.display_id || inspectRow.id}
                            </h3>
                            <button type="button" onClick={() => setInspectRow(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="space-y-2 text-xs">
                            {Object.entries({ ...inspectedInfo, ...inspectedFields }).map(([key, val]) => (
                                <div key={key} className="flex justify-between gap-3 border-b border-slate-100 pb-1.5">
                                    <span className="capitalize text-slate-500">{key.replace(/_/g, ' ')}</span>
                                    <span className="font-medium text-slate-900 text-right">{String(val ?? '—')}</span>
                                </div>
                            ))}
                            {inspectedOffline.customer_note && (
                                <div className="rounded-lg bg-slate-50 p-2.5 text-slate-700">
                                    <p className="font-semibold text-[11px] uppercase text-slate-500">Customer Note</p>
                                    <p className="mt-0.5">{inspectedOffline.customer_note}</p>
                                </div>
                            )}
                            {inspectedOffline.note && (
                                <div className="rounded-lg bg-rose-50 p-2.5 text-rose-800">
                                    <p className="font-semibold text-[11px] uppercase">Admin Denial Note</p>
                                    <p className="mt-0.5">{inspectedOffline.note}</p>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setInspectRow(null)}
                                className="rounded-lg border border-slate-300 px-4 py-1.5 text-xs font-semibold text-slate-700"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Verify Confirm */}
            <ConfirmModal
                open={verifyTarget !== null}
                onOpenChange={(o) => !o && setVerifyTarget(null)}
                title="Verify Offline Payment"
                description={`Confirm receipt of ${formatCurrency(verifyTarget?.order_amount)} for Order #${verifyTarget?.display_id || verifyTarget?.id || ''}? This marks the order Paid and Confirmed.`}
                confirmLabel="Verify & Confirm"
                tone="primary"
                onConfirm={async () => {
                    if (!verifyTarget) return;
                    try {
                        await axios.post('/admin/order/offline-payment', {
                            id: verifyTarget.id,
                            verify: 'yes',
                        });
                        toast.success('Offline payment verified');
                        router.reload();
                    } catch (err) {
                        toast.error('Verification failed', extractAxiosError(err, 'Unable to verify payment.'));
                    }
                }}
            />

            {/* Switch to COD Confirm */}
            <ConfirmModal
                open={codTarget !== null}
                onOpenChange={(o) => !o && setCodTarget(null)}
                title="Switch Order to Cash on Delivery"
                description={`Switch Order #${codTarget?.display_id || codTarget?.id || ''} from offline payment to Cash on Delivery?`}
                confirmLabel="Switch to COD"
                tone="warning"
                onConfirm={async () => {
                    if (!codTarget) return;
                    try {
                        await axios.post(`/admin/order/switch-to-cod/${codTarget.id}`);
                        toast.success('Order switched to COD');
                        router.reload();
                    } catch (err) {
                        toast.error('Switch failed', extractAxiosError(err, 'Unable to switch order to COD.'));
                    }
                }}
            />

            {/* Deny With Note Modal */}
            <ConfirmModal
                open={denyTarget !== null}
                onOpenChange={(o) => !o && setDenyTarget(null)}
                title="Deny Offline Payment"
                description={`Provide a denial reason for Order #${denyTarget?.display_id || denyTarget?.id || ''} (e.g. reference not matched in bank statement).`}
                confirmLabel="Deny Payment"
                tone="danger"
                requireReason
                reasonLabel="Denial Note"
                onConfirm={async (note) => {
                    if (!denyTarget) return;
                    try {
                        await axios.post('/admin/order/offline-payment', {
                            id: denyTarget.id,
                            verify: 'no',
                            note,
                        });
                        toast.success('Offline payment denied');
                        router.reload();
                    } catch (err) {
                        toast.error('Deny failed', extractAxiosError(err, 'Unable to deny offline payment.'));
                    }
                }}
            />
        </div>
    );
}

export default function OfflinePayments(props: OfflinePaymentsProps) {
    return (
        <AdminShell
            title="Offline Payment Verification"
            subtitle="Verify manual bank/PayNow transfers, switch unpaid orders to COD, or deny invalid proofs."
        >
            <Head title="Offline Payments" />
            <OfflinePaymentsContent {...props} />
        </AdminShell>
    );
}
