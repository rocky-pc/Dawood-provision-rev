import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    CheckCircle2,
    Clock,
    Download,
    Eye,
    Landmark,
    Store as StoreIcon,
    Wallet,
    X,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type WithdrawTab = 'all' | 'pending' | 'approved' | 'denied';

interface StoreWalletSummary {
    total_earning?: number;
    total_withdrawn?: number;
    pending_withdraw?: number;
    collected_cash?: number;
    balance?: number;
}

interface WithdrawMethodInfo {
    id: number;
    method_name: string;
}

interface StoreWithdrawRow {
    id: number;
    vendor_id?: number | null;
    store_id?: number | null;
    amount: number;
    approved?: number | boolean | null;
    status?: string | null;
    type?: string | null;
    transaction_note?: string | null;
    sender_note?: string | null;
    user_note?: string | null;
    withdrawal_method_id?: number | null;
    withdrawal_method_fields?: Record<string, unknown> | string | null;
    created_at?: string | null;
    vendor?: {
        id: number;
        f_name?: string | null;
        l_name?: string | null;
        phone?: string | null;
        email?: string | null;
        wallet?: StoreWalletSummary | null;
        stores?: Array<{ id: number; name: string }>;
    } | null;
    store?: {
        id: number;
        name: string;
        phone?: string | null;
    } | null;
    method?: WithdrawMethodInfo | null;
    disbursement_method?: WithdrawMethodInfo | null;
    disbursementMethod?: WithdrawMethodInfo | null;
}

interface WithdrawSummary {
    total?: number;
    pending?: number;
    approved?: number;
    denied?: number;
    total_amount?: number;
    pending_amount?: number;
    approved_amount?: number;
    denied_amount?: number;
}

interface StoreWithdrawsProps {
    withdrawRequests?: Paginated<StoreWithdrawRow> | StoreWithdrawRow[];
    withdraw_req?: Paginated<StoreWithdrawRow> | StoreWithdrawRow[];
    withdraws?: Paginated<StoreWithdrawRow> | StoreWithdrawRow[];
    status?: string;
    summary?: WithdrawSummary;
    filters?: {
        search?: string;
        status?: string;
    };
}

const TABS: Array<{ key: WithdrawTab; label: string }> = [
    { key: 'all', label: 'All Requests' },
    { key: 'pending', label: 'Pending' },
    { key: 'approved', label: 'Approved' },
    { key: 'denied', label: 'Denied' },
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

function parseFields(raw: Record<string, unknown> | string | null | undefined): Record<string, unknown> {
    if (!raw) return {};
    if (typeof raw !== 'string') return raw;
    try {
        const decoded = JSON.parse(raw);
        return typeof decoded === 'object' && decoded !== null ? (decoded as Record<string, unknown>) : {};
    } catch {
        return {};
    }
}

function resolveStatus(row: StoreWithdrawRow): 'pending' | 'approved' | 'denied' {
    if (typeof row.status === 'string') {
        const s = row.status.toLowerCase();
        if (s === 'approved' || s === '1') return 'approved';
        if (s === 'denied' || s === 'rejected' || s === '2') return 'denied';
        if (s === 'pending' || s === '0') return 'pending';
    }
    if (row.approved === true || row.approved === 1) return 'approved';
    if (row.approved === 2) return 'denied';
    return 'pending';
}

function getStoreName(row: StoreWithdrawRow): string {
    return row.store?.name ?? row.vendor?.stores?.[0]?.name ?? 'Store';
}

function getVendorName(row: StoreWithdrawRow): string {
    const full = `${row.vendor?.f_name ?? ''} ${row.vendor?.l_name ?? ''}`.trim();
    return full || getStoreName(row);
}

function getMethodName(row: StoreWithdrawRow): string {
    return (
        row.method?.method_name ??
        row.disbursement_method?.method_name ??
        row.disbursementMethod?.method_name ??
        (row.type === 'disbursement' ? 'Disbursement' : 'Manual Method')
    );
}

function getWalletBalance(w?: StoreWalletSummary | null): number | null {
    if (!w) return null;
    if (typeof w.balance === 'number') return w.balance;
    const earned = Number(w.total_earning ?? 0);
    const withdrawn = Number(w.total_withdrawn ?? 0);
    const pending = Number(w.pending_withdraw ?? 0);
    const cash = Number(w.collected_cash ?? 0);
    return Math.max(0, earned - withdrawn - pending - cash);
}

function StoreWithdrawsContent({
    withdrawRequests,
    withdraw_req,
    withdraws,
    status = 'all',
    summary,
    filters,
}: StoreWithdrawsProps) {
    const toast = useToast();
    const source = withdrawRequests ?? withdraw_req ?? withdraws;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const initialTab = filters?.status ?? status;
    const activeTab = (TABS.some((t) => t.key === initialTab) ? initialTab : 'all') as WithdrawTab;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [detailRow, setDetailRow] = useState<StoreWithdrawRow | null>(null);
    const [approveTarget, setApproveTarget] = useState<StoreWithdrawRow | null>(null);
    const [denyTarget, setDenyTarget] = useState<StoreWithdrawRow | null>(null);

    const kpi = useMemo(() => {
        const pendingCount = summary?.pending ?? rows.filter((r) => resolveStatus(r) === 'pending').length;
        const approvedCount = summary?.approved ?? rows.filter((r) => resolveStatus(r) === 'approved').length;
        const deniedCount = summary?.denied ?? rows.filter((r) => resolveStatus(r) === 'denied').length;
        const pendingAmt =
            summary?.pending_amount ??
            rows.filter((r) => resolveStatus(r) === 'pending').reduce((acc, r) => acc + Number(r.amount || 0), 0);
        const approvedAmt =
            summary?.approved_amount ??
            rows.filter((r) => resolveStatus(r) === 'approved').reduce((acc, r) => acc + Number(r.amount || 0), 0);
        return { pendingCount, approvedCount, deniedCount, pendingAmt, approvedAmt };
    }, [summary, rows]);

    const applyFilter = (next: { tab?: WithdrawTab; search?: string; page?: number }) => {
        const targetTab = next.tab ?? activeTab;
        router.get(
            '/admin/transactions/store/withdraw_list',
            {
                status: targetTab,
                search: (next.search ?? search) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const submitDecision = async (row: StoreWithdrawRow, approved: 1 | 2, note?: string) => {
        try {
            await axios.post(`/admin/transactions/store/withdraw-status/${row.id}`, {
                approved,
                note: note ?? '',
            });
            toast.success(
                approved === 1 ? 'Withdrawal approved' : 'Withdrawal denied',
                `Request #${row.id} (${formatCurrency(row.amount)}) has been ${approved === 1 ? 'approved' : 'denied'}.`,
            );
            setDetailRow(null);
            router.reload();
        } catch (err) {
            toast.error('Action failed', extractAxiosError(err, 'Unable to update withdrawal request.'));
            throw err;
        }
    };

    const exportUrl = (type: 'excel' | 'csv') => {
        const params = new URLSearchParams({ type, status: activeTab });
        if (search.trim()) params.set('search', search.trim());
        return `/admin/transactions/store/withdraw_export?${params.toString()}`;
    };

    const columns: ColumnDef<StoreWithdrawRow>[] = [
        {
            id: 'id',
            header: 'Request',
            accessor: (r) => (
                <div>
                    <p className="font-mono font-semibold text-slate-900">#{r.id}</p>
                    <span className="inline-block mt-0.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-600">
                        {r.type ?? 'manual'}
                    </span>
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Store & Vendor',
            accessor: (r) => {
                const vendorId = r.vendor?.id ?? r.vendor_id;
                const storeId = r.store?.id ?? r.store_id ?? r.vendor?.stores?.[0]?.id;
                return (
                    <div>
                        {storeId ? (
                            <Link href={`/admin/store/view/${storeId}`} className="font-semibold text-slate-900 hover:text-teal-700">
                                {getStoreName(r)}
                            </Link>
                        ) : (
                            <p className="font-semibold text-slate-900">{getStoreName(r)}</p>
                        )}
                        <p className="text-xs text-slate-500">
                            {vendorId ? (
                                <Link href={`/admin/users/vendor/view/${vendorId}`} className="hover:underline text-teal-700">
                                    {getVendorName(r)}
                                </Link>
                            ) : (
                                getVendorName(r)
                            )}
                            {r.vendor?.phone ? ` · ${r.vendor.phone}` : ''}
                        </p>
                    </div>
                );
            },
        },
        {
            id: 'method',
            header: 'Method',
            accessor: (r) => {
                const fields = parseFields(r.withdrawal_method_fields);
                const accNum = fields.account_number ?? fields.account_no ?? fields.iban;
                const accMasked =
                    typeof accNum === 'string' || typeof accNum === 'number'
                        ? `•••• ${String(accNum).slice(-4)}`
                        : typeof fields.account_name === 'string'
                          ? fields.account_name
                          : null;
                return (
                    <div className="text-xs">
                        <p className="font-medium text-slate-800">{getMethodName(r)}</p>
                        {accMasked && <p className="text-slate-500 font-mono">{accMasked}</p>}
                    </div>
                );
            },
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (r) => <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(r.amount)}</span>,
        },
        {
            id: 'wallet_balance',
            header: 'Wallet Balance',
            align: 'right',
            accessor: (r) => {
                const bal = getWalletBalance(r.vendor?.wallet);
                return (
                    <span className="tabular-nums text-xs font-medium text-slate-600">
                        {bal !== null ? formatCurrency(bal) : '—'}
                    </span>
                );
            },
        },
        {
            id: 'created_at',
            header: 'Requested At',
            accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <div>
                    <StatusBadge status={resolveStatus(r)} />
                    {r.transaction_note && (
                        <p className="mt-1 max-w-[180px] truncate text-[11px] text-slate-500" title={r.transaction_note}>
                            {r.transaction_note}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => {
                const st = resolveStatus(r);
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setDetailRow(r)}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                            title="Inspect withdraw details"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </button>
                        {st === 'pending' && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => setApproveTarget(r)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Approve
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setDenyTarget(r)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Deny
                                </button>
                            </>
                        )}
                    </div>
                );
            },
        },
    ];

    const detailFields = detailRow ? parseFields(detailRow.withdrawal_method_fields) : {};

    return (
        <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Pending Requests</span>
                        <Clock className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-600">{kpi.pendingCount}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{formatCurrency(kpi.pendingAmt)} awaiting review</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Approved Payouts</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">{kpi.approvedCount}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">{formatCurrency(kpi.approvedAmt)} settled</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Denied Requests</span>
                        <XCircle className="h-4 w-4 text-rose-500" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-rose-600">{kpi.deniedCount}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Returned to vendor wallet</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Listed</span>
                        <Wallet className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">
                        {pagination?.total ?? summary?.total ?? rows.length}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">Store withdrawal queue</p>
                </div>
            </div>

            {/* Status Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                    {TABS.map((t) => (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => applyFilter({ tab: t.key, page: 1 })}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                                activeTab === t.key
                                    ? 'bg-teal-700 text-white'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>
                <div className="flex items-center gap-2">
                    <a
                        href={exportUrl('excel')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                    <a
                        href={exportUrl('csv')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        CSV
                    </a>
                </div>
            </div>

            {/* Table */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search by store, vendor, or request ID...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilter({ search: val, page: 1 });
                    },
                }}
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              lastPage: pagination.last_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              onPageChange: (p) => applyFilter({ page: p }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <StoreIcon className="h-8 w-8" />,
                    title: 'No store withdrawal requests',
                    description: 'Requests submitted by vendors or generated via disbursement will appear here.',
                }}
            />

            {/* Detail Modal */}
            {detailRow && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2.5">
                                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                                    <Landmark className="h-4 w-4" />
                                </div>
                                <div>
                                    <h3 className="text-base font-semibold text-slate-900">
                                        Withdraw Request #{detailRow.id}
                                    </h3>
                                    <p className="text-xs text-slate-500">
                                        {getStoreName(detailRow)} · {formatDateTime(detailRow.created_at)}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDetailRow(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 space-y-4 text-sm">
                            <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                                <div>
                                    <p className="text-xs text-slate-500">Requested Amount</p>
                                    <p className="text-xl font-bold tabular-nums text-slate-900">
                                        {formatCurrency(detailRow.amount)}
                                    </p>
                                </div>
                                <StatusBadge status={resolveStatus(detailRow)} />
                            </div>

                            <div className="grid grid-cols-2 gap-3 text-xs">
                                <div className="rounded-lg border border-slate-200 p-3">
                                    <p className="text-slate-500">Vendor Owner</p>
                                    <p className="mt-0.5 font-semibold text-slate-900">{getVendorName(detailRow)}</p>
                                    <p className="text-slate-500">{detailRow.vendor?.phone ?? detailRow.vendor?.email ?? '—'}</p>
                                </div>
                                <div className="rounded-lg border border-slate-200 p-3">
                                    <p className="text-slate-500">Wallet Snapshot</p>
                                    <p className="mt-0.5 font-semibold tabular-nums text-slate-900">
                                        Balance:{' '}
                                        {getWalletBalance(detailRow.vendor?.wallet) !== null
                                            ? formatCurrency(getWalletBalance(detailRow.vendor?.wallet))
                                            : '—'}
                                    </p>
                                    <p className="text-slate-500 tabular-nums">
                                        Pending: {formatCurrency(detailRow.vendor?.wallet?.pending_withdraw)}
                                    </p>
                                </div>
                            </div>

                            <div className="rounded-lg border border-slate-200 p-3">
                                <p className="text-xs font-semibold text-slate-700 mb-2">
                                    Payout Method: {getMethodName(detailRow)}
                                </p>
                                {Object.keys(detailFields).length === 0 ? (
                                    <p className="text-xs text-slate-500">No custom account fields recorded.</p>
                                ) : (
                                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                        {Object.entries(detailFields).map(([k, v]) => (
                                            <div key={k} className="rounded bg-slate-50 px-2.5 py-1.5">
                                                <dt className="text-slate-500 capitalize">{k.replace(/_/g, ' ')}</dt>
                                                <dd className="font-medium text-slate-900 break-all">
                                                    {v === null || v === undefined ? '—' : String(v)}
                                                </dd>
                                            </div>
                                        ))}
                                    </dl>
                                )}
                            </div>

                            {(detailRow.transaction_note || detailRow.user_note || detailRow.sender_note) && (
                                <div className="rounded-lg border border-slate-200 p-3 text-xs space-y-1">
                                    {detailRow.transaction_note && (
                                        <p>
                                            <span className="font-semibold text-slate-700">Admin Note:</span>{' '}
                                            <span className="text-slate-600">{detailRow.transaction_note}</span>
                                        </p>
                                    )}
                                    {detailRow.user_note && (
                                        <p>
                                            <span className="font-semibold text-slate-700">Vendor Note:</span>{' '}
                                            <span className="text-slate-600">{detailRow.user_note}</span>
                                        </p>
                                    )}
                                    {detailRow.sender_note && (
                                        <p>
                                            <span className="font-semibold text-slate-700">Sender Note:</span>{' '}
                                            <span className="text-slate-600">{detailRow.sender_note}</span>
                                        </p>
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                            <button
                                type="button"
                                onClick={() => setDetailRow(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Close
                            </button>
                            {resolveStatus(detailRow) === 'pending' && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setDenyTarget(detailRow);
                                            setDetailRow(null);
                                        }}
                                        className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                    >
                                        Deny
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setApproveTarget(detailRow);
                                            setDetailRow(null);
                                        }}
                                        className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                                    >
                                        Approve Payout
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Approve ConfirmModal with Note */}
            <ConfirmModal
                open={Boolean(approveTarget)}
                onOpenChange={(open) => !open && setApproveTarget(null)}
                title="Approve Store Withdrawal?"
                description={
                    approveTarget
                        ? `Approve payout of ${formatCurrency(approveTarget.amount)} to ${getStoreName(approveTarget)}? This marks the withdrawal as settled and updates the vendor wallet.`
                        : ''
                }
                confirmLabel="Approve Payout"
                tone="primary"
                requireReason
                reasonLabel="Transaction / Approval Note"
                onConfirm={async (note) => {
                    if (approveTarget) {
                        await submitDecision(approveTarget, 1, note);
                    }
                }}
            />

            {/* Deny ConfirmModal with Note */}
            <ConfirmModal
                open={Boolean(denyTarget)}
                onOpenChange={(open) => !open && setDenyTarget(null)}
                title="Deny Store Withdrawal?"
                description={
                    denyTarget
                        ? `Deny withdrawal request #${denyTarget.id} (${formatCurrency(denyTarget.amount)}) from ${getStoreName(denyTarget)}? Pending balance will be released back to the vendor wallet.`
                        : ''
                }
                confirmLabel="Deny Request"
                tone="danger"
                requireReason
                reasonLabel="Denial Reason / Note"
                onConfirm={async (note) => {
                    if (denyTarget) {
                        await submitDecision(denyTarget, 2, note);
                    }
                }}
            />
        </div>
    );
}

export default function StoreWithdraws(props: StoreWithdrawsProps) {
    return (
        <AdminShell
            title="Store Withdrawals"
            subtitle="Review vendor payout requests, verify bank/PayNow details, and settle or deny withdrawals."
        >
            <Head title="Store Withdrawals" />
            <StoreWithdrawsContent {...props} />
        </AdminShell>
    );
}
