import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    CheckCircle2,
    Pencil,
    Plus,
    RotateCcw,
    Trash2,
    Wallet,
    X,
    XCircle,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

type RefundTab = 'requested' | 'approved' | 'refunded' | 'rejected' | 'canceled';

interface RefundRequestRow {
    id: number;
    order_id?: number;
    order_status?: string | null;
    refund_status?: string | null;
    refund_method?: string | null;
    refund_amount?: number | null;
    order_amount?: number | null;
    customer_reason?: string | null;
    customer_note?: string | null;
    admin_note?: string | null;
    image?: string[] | string | null;
    created_at?: string | null;
    order?: {
        id: number;
        display_id?: string | null;
        order_amount: number;
        order_status: string;
        payment_status?: string | null;
        payment_method?: string | null;
        customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
        store?: { id: number; name: string } | null;
    } | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    refund?: {
        id: number;
        refund_amount: number;
        refund_status: string;
        refund_method?: string | null;
        customer_reason?: string | null;
        customer_note?: string | null;
        admin_note?: string | null;
        image?: string[] | string | null;
    } | null;
}

interface RefundReasonRow {
    id: number;
    reason: string;
    status: boolean;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface RefundsProps {
    refunds?: Paginated<RefundRequestRow> | RefundRequestRow[];
    orders?: Paginated<RefundRequestRow> | RefundRequestRow[];
    status?: string;
    refundMode?: boolean;
    refundActiveStatus?: boolean;
    refundReasons?: Paginated<RefundReasonRow> | RefundReasonRow[];
    reasons?: Paginated<RefundReasonRow> | RefundReasonRow[];
    filters?: {
        search?: string;
    };
}

const TABS: Array<{ key: RefundTab; label: string }> = [
    { key: 'requested', label: 'Requested' },
    { key: 'approved', label: 'Approved' },
    { key: 'refunded', label: 'Refunded' },
    { key: 'rejected', label: 'Rejected' },
    { key: 'canceled', label: 'Canceled' },
];

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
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

function parseImages(raw: string[] | string | null | undefined): string[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const decoded = JSON.parse(raw);
        return Array.isArray(decoded) ? (decoded as string[]) : [];
    } catch {
        return [];
    }
}

function RefundsContent({
    refunds,
    orders,
    status = 'requested',
    refundMode,
    refundActiveStatus,
    refundReasons,
    reasons,
    filters,
}: RefundsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const activeTab = (TABS.some((t) => t.key === status) ? status : 'requested') as RefundTab;
    const source = refunds ?? orders;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const reasonList = unwrapRows(refundReasons ?? reasons);
    const isRefundModeOn = Boolean(refundMode ?? refundActiveStatus ?? true);

    const [search, setSearch] = useState(filters?.search ?? '');

    // Approve & Reject modals
    const [approveTarget, setApproveTarget] = useState<RefundRequestRow | null>(null);
    const [approveMethod, setApproveMethod] = useState<'wallet' | 'manual'>('wallet');
    const [approveConfirmOpen, setApproveConfirmOpen] = useState(false);
    const [rejectTarget, setRejectTarget] = useState<RefundRequestRow | null>(null);

    // Refund Reason CRUD state
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingReasonId, setEditingReasonId] = useState<number | null>(null);
    const [reasonTexts, setReasonTexts] = useState<Record<string, string>>({});
    const [savingReason, setSavingReason] = useState(false);
    const [deleteReasonId, setDeleteReasonId] = useState<number | null>(null);

    const applyFilter = (next: { tab?: RefundTab; search?: string; page?: number }) => {
        const targetTab = next.tab ?? activeTab;
        router.get(
            `/admin/refund/${targetTab}`,
            {
                search: (next.search ?? search) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const getOrderId = (r: RefundRequestRow) => r.order?.id ?? r.order_id ?? r.id;
    const getDisplayId = (r: RefundRequestRow) => r.order?.display_id ?? String(getOrderId(r));
    const getAmount = (r: RefundRequestRow) => r.refund_amount ?? r.refund?.refund_amount ?? r.order_amount ?? r.order?.order_amount ?? 0;
    const getStatus = (r: RefundRequestRow) => r.refund_status ?? r.refund?.refund_status ?? r.order_status ?? r.order?.order_status ?? 'requested';
    const getReason = (r: RefundRequestRow) => r.customer_reason ?? r.refund?.customer_reason ?? '—';
    const getCustomerNote = (r: RefundRequestRow) => r.customer_note ?? r.refund?.customer_note ?? null;
    const getAdminNote = (r: RefundRequestRow) => r.admin_note ?? r.refund?.admin_note ?? null;

    const resetReasonForm = () => {
        setEditingReasonId(null);
        setReasonTexts({});
    };

    const startEditReason = (row: RefundReasonRow) => {
        setEditingReasonId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.reason;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'reason')?.value ?? '';
            }
        });
        setReasonTexts(map);
    };

    const submitReason = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultText = (reasonTexts[primary] ?? '').trim();
        if (!defaultText) {
            toast.error('Reason required', 'Enter a default refund reason.');
            return;
        }
        const payload = {
            reason_id: editingReasonId ?? undefined,
            reason: locales.map((l) => reasonTexts[l.code] ?? (l.code === primary ? defaultText : '')),
            lang: locales.map((l) => l.code),
        };
        setSavingReason(true);
        try {
            if (editingReasonId) {
                await axios.put('/admin/refund/reason-update', payload);
                toast.success('Refund reason updated');
            } else {
                await axios.post('/admin/refund/refund_reason', payload);
                toast.success('Refund reason added');
            }
            resetReasonForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save refund reason.'));
        } finally {
            setSavingReason(false);
        }
    };

    const refundColumns: ColumnDef<RefundRequestRow>[] = [
        {
            id: 'order',
            header: 'Order',
            accessor: (r) => {
                const oid = getOrderId(r);
                return (
                    <div>
                        <Link href={`/admin/order/details/${oid}`} className="font-mono font-semibold text-teal-700 hover:underline">
                            #{getDisplayId(r)}
                        </Link>
                        <p className="text-[11px] text-slate-500">{formatDateTime(r.created_at)}</p>
                    </div>
                );
            },
        },
        {
            id: 'customer',
            header: 'Customer & Store',
            accessor: (r) => {
                const cust = r.customer ?? r.order?.customer;
                return (
                    <div className="text-xs">
                        <p className="font-semibold text-slate-900">
                            {cust ? `${cust.f_name ?? ''} ${cust.l_name ?? ''}` : 'Guest'}
                        </p>
                        <p className="text-slate-500">
                            {cust?.phone ?? '—'} · {r.order?.store?.name ?? '—'}
                        </p>
                    </div>
                );
            },
        },
        {
            id: 'reason',
            header: 'Customer Reason & Evidence',
            accessor: (r) => {
                const imgs = parseImages(r.image ?? r.refund?.image);
                const cNote = getCustomerNote(r);
                const aNote = getAdminNote(r);
                return (
                    <div className="text-xs space-y-1 max-w-xs">
                        <p className="font-medium text-slate-900">{getReason(r)}</p>
                        {cNote && <p className="text-slate-500 line-clamp-2">{cNote}</p>}
                        {aNote && <p className="text-rose-600">Admin: {aNote}</p>}
                        {imgs.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                                {imgs.map((img, i) => (
                                    <a
                                        key={i}
                                        href={img.startsWith('http') ? img : `/storage/refund/${img}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-teal-700 hover:bg-teal-50"
                                    >
                                        Photo {i + 1}
                                    </a>
                                ))}
                            </div>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'amount',
            header: 'Refund Amount',
            align: 'right',
            accessor: (r) => (
                <div className="text-right">
                    <p className="font-semibold tabular-nums text-slate-900">{formatCurrency(getAmount(r))}</p>
                    {(r.refund_method ?? r.refund?.refund_method) && (
                        <p className="text-[11px] capitalize text-slate-500">
                            {(r.refund_method ?? r.refund?.refund_method ?? '').replace(/_/g, ' ')}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => <StatusBadge status={getStatus(r)} />,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => {
                const st = getStatus(r).toLowerCase();
                const actionable = st === 'pending' || st === 'requested' || st === 'refund_requested';
                if (!actionable) {
                    return (
                        <Link
                            href={`/admin/order/details/${getOrderId(r)}`}
                            className="text-xs font-semibold text-teal-700 hover:underline"
                        >
                            View Order
                        </Link>
                    );
                }
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => {
                                setApproveTarget(r);
                                setApproveMethod('wallet');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                        </button>
                        <button
                            type="button"
                            onClick={() => setRejectTarget(r)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                        >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                        </button>
                    </div>
                );
            },
        },
    ];

    const reasonColumns: ColumnDef<RefundReasonRow>[] = [
        { id: 'id', header: 'SL', width: '70px', accessor: (r) => <span className="font-mono text-xs text-slate-500">#{r.id}</span> },
        { id: 'reason', header: 'Refund Reason', accessor: (r) => <span className="font-medium text-slate-900">{r.reason}</span> },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle refund reason ${r.reason}`}
                    onToggle={async (next) => {
                        await axios.get(`/admin/refund/status/${r.id}/${next ? 1 : 0}`);
                        toast.success('Refund reason status updated');
                        router.reload();
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEditReason(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteReasonId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {/* Refund Mode Bar + Status Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5">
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

                <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                    <span className="text-xs font-semibold text-slate-700">Customer Refund Request Mode</span>
                    <StatusToggle
                        checked={isRefundModeOn}
                        label="Toggle Order Refund Request Mode"
                        onToggle={async () => {
                            const { data } = await axios.get<{ message?: string }>('/admin/refund/refund_mode');
                            toast.success('Refund mode updated', data.message);
                            router.reload();
                        }}
                    />
                </div>
            </div>

            {/* Refund Requests Table */}
            <DataTable
                columns={refundColumns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search order #, customer, reason...',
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
                    icon: <RotateCcw className="h-8 w-8" />,
                    title: 'No refund requests in this queue',
                    description: 'Customer refund requests and completed payouts appear here.',
                }}
            />

            {/* Refund Reasons CRUD */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
                <form onSubmit={submitReason} className="lg:col-span-5">
                    <FormSection
                        title={editingReasonId ? 'Edit Refund Reason' : 'Add Refund Reason'}
                        description="Customer-selectable refund reasons shown during order refund requests."
                        columns={1}
                    >
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField
                                    name={`reason-${loc.code}`}
                                    label={`Reason (${loc.label})`}
                                    required={loc.code === locales[0]?.code}
                                >
                                    <input
                                        id={`reason-${loc.code}`}
                                        value={reasonTexts[loc.code] ?? ''}
                                        onChange={(e) => setReasonTexts({ ...reasonTexts, [loc.code]: e.target.value })}
                                        placeholder="e.g. Damaged item upon delivery"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>

                        <div className="flex items-center justify-end gap-2">
                            {editingReasonId && (
                                <button
                                    type="button"
                                    onClick={resetReasonForm}
                                    className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-700"
                                >
                                    Cancel
                                </button>
                            )}
                            <button
                                type="submit"
                                disabled={savingReason}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                {savingReason ? 'Saving...' : editingReasonId ? 'Update Reason' : 'Add Reason'}
                            </button>
                        </div>
                    </FormSection>
                </form>

                <div className="lg:col-span-7">
                    <DataTable
                        columns={reasonColumns}
                        data={reasonList}
                        emptyState={{
                            icon: <Wallet className="h-7 w-7" />,
                            title: 'No refund reasons configured',
                            description: 'Add standard reasons on the left for customers to select.',
                        }}
                    />
                </div>
            </div>

            {/* Approve Refund Method Selector Modal */}
            {approveTarget && !approveConfirmOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Approve Refund — Order #{getDisplayId(approveTarget)}
                            </h3>
                            <button type="button" onClick={() => setApproveTarget(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <p className="text-xs text-slate-600">
                            Refund amount: <strong className="text-slate-900">{formatCurrency(getAmount(approveTarget))}</strong>. Select how the refund should be disbursed:
                        </p>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                type="button"
                                onClick={() => setApproveMethod('wallet')}
                                className={`rounded-xl border p-3 text-left transition-colors ${
                                    approveMethod === 'wallet'
                                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                                        : 'border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <p className="text-xs font-bold">Customer Wallet</p>
                                <p className="mt-0.5 text-[11px] text-slate-500">Instant credit to customer wallet</p>
                            </button>
                            <button
                                type="button"
                                onClick={() => setApproveMethod('manual')}
                                className={`rounded-xl border p-3 text-left transition-colors ${
                                    approveMethod === 'manual'
                                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                                        : 'border-slate-200 hover:bg-slate-50'
                                }`}
                            >
                                <p className="text-xs font-bold">Manual Payout</p>
                                <p className="mt-0.5 text-[11px] text-slate-500">Bank / PayNow / gateway refund</p>
                            </button>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setApproveTarget(null)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={() => setApproveConfirmOpen(true)}
                                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                                Continue
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Approve ConfirmModal */}
            <ConfirmModal
                open={approveConfirmOpen && approveTarget !== null}
                onOpenChange={(o) => {
                    setApproveConfirmOpen(o);
                    if (!o) setApproveTarget(null);
                }}
                title="Confirm Refund Approval"
                description={`Approve ${formatCurrency(approveTarget ? getAmount(approveTarget) : 0)} refund via ${approveMethod === 'wallet' ? 'Customer Wallet' : 'Manual Payout'} for Order #${approveTarget ? getDisplayId(approveTarget) : ''}?`}
                confirmLabel="Approve Refund"
                tone="primary"
                onConfirm={async () => {
                    if (!approveTarget) return;
                    try {
                        await axios.post('/admin/order/status', {
                            id: getOrderId(approveTarget),
                            order_status: 'refunded',
                            refund_method: approveMethod === 'wallet' ? 'refund_to_wallet' : 'manual',
                        });
                        toast.success('Refund approved and processed');
                        router.reload();
                    } catch (err) {
                        toast.error('Approval failed', extractAxiosError(err, 'Unable to approve refund.'));
                    }
                }}
            />

            {/* Reject ConfirmModal */}
            <ConfirmModal
                open={rejectTarget !== null}
                onOpenChange={(o) => !o && setRejectTarget(null)}
                title="Reject Refund Request"
                description={`Reject refund request for Order #${rejectTarget ? getDisplayId(rejectTarget) : ''}? Provide an admin note for the customer.`}
                confirmLabel="Reject Refund"
                tone="danger"
                requireReason
                reasonLabel="Admin Rejection Note"
                onConfirm={async (adminNote) => {
                    if (!rejectTarget) return;
                    try {
                        await axios.put('/admin/refund/order_refund_rejection', {
                            order_id: getOrderId(rejectTarget),
                            admin_note: adminNote,
                        });
                        toast.success('Refund request rejected');
                        router.reload();
                    } catch (err) {
                        toast.error('Rejection failed', extractAxiosError(err, 'Unable to reject refund request.'));
                    }
                }}
            />

            {/* Delete Reason ConfirmModal */}
            <ConfirmModal
                open={deleteReasonId !== null}
                onOpenChange={(o) => !o && setDeleteReasonId(null)}
                title="Delete Refund Reason"
                description="Remove this refund reason from customer selection?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteReasonId) return;
                    try {
                        await axios.delete(`/admin/refund/reason_delete/${deleteReasonId}`);
                        toast.success('Refund reason deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete refund reason.'));
                    }
                }}
            />
        </div>
    );
}

export default function Refunds(props: RefundsProps) {
    return (
        <AdminShell
            title="Refund Requests & Reasons"
            subtitle="Review customer refund claims, disburse to wallet or manual payout, and manage refund reasons."
        >
            <Head title="Refunds" />
            <RefundsContent {...props} />
        </AdminShell>
    );
}
