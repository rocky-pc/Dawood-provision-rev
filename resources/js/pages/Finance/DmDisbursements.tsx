import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    CheckCircle2,
    ChevronDown,
    ChevronRight,
    Clock,
    Download,
    Eye,
    Layers,
    Play,
    Truck,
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

type BatchStatus = 'all' | 'pending' | 'partially_completed' | 'completed' | 'canceled';
type DetailActionStatus = 'pending' | 'completed' | 'canceled';

interface DmDisbursementDetailRow {
    id: number;
    disbursement_id: number;
    delivery_man_id?: number | null;
    disbursement_amount: number;
    payment_method?: number | null;
    status: string;
    created_at?: string | null;
    delivery_man?: {
        id: number;
        f_name?: string | null;
        l_name?: string | null;
        phone?: string | null;
        zone?: { id: number; name: string } | null;
    } | null;
    deliveryMan?: {
        id: number;
        f_name?: string | null;
        l_name?: string | null;
        phone?: string | null;
        zone?: { id: number; name: string } | null;
    } | null;
    withdraw_method?: {
        id: number;
        method_name: string;
    } | null;
    method?: {
        id: number;
        method_name: string;
    } | null;
}

interface DmDisbursementBatchRow {
    id: number;
    title: string;
    description?: string | null;
    total_amount: number;
    status: string;
    created_for?: string | null;
    created_at?: string | null;
    details_count?: number;
    details?: DmDisbursementDetailRow[];
}

interface PayoutSummary {
    pending?: number;
    completed?: number;
    canceled?: number;
    total_amount?: number;
}

interface DmDisbursementsProps {
    disbursements?: Paginated<DmDisbursementBatchRow> | DmDisbursementBatchRow[];
    batches?: Paginated<DmDisbursementBatchRow> | DmDisbursementBatchRow[];
    status?: string;
    batch_summary?: Record<string, number>;
    payout_summary?: PayoutSummary;
    min_amount?: number;
    filters?: {
        search?: string;
        status?: string;
    };
}

const TABS: Array<{ key: BatchStatus; label: string }> = [
    { key: 'all', label: 'All Batches' },
    { key: 'pending', label: 'Pending' },
    { key: 'partially_completed', label: 'Partially Completed' },
    { key: 'completed', label: 'Completed' },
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

function getDm(d: DmDisbursementDetailRow) {
    return d.deliveryMan ?? d.delivery_man ?? null;
}

function getDmLabel(d: DmDisbursementDetailRow): string {
    const dm = getDm(d);
    const full = `${dm?.f_name ?? ''} ${dm?.l_name ?? ''}`.trim();
    return full || `Deliveryman #${d.delivery_man_id ?? d.id}`;
}

function getMethodLabel(d: DmDisbursementDetailRow): string {
    return d.withdraw_method?.method_name ?? d.method?.method_name ?? (d.payment_method ? `Method #${d.payment_method}` : 'Default');
}

function DmDisbursementsContent({
    disbursements,
    batches,
    status = 'all',
    batch_summary,
    payout_summary,
    min_amount,
    filters,
}: DmDisbursementsProps) {
    const toast = useToast();
    const source = disbursements ?? batches;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const initialTab = filters?.status ?? status;
    const activeTab = (TABS.some((t) => t.key === initialTab) ? initialTab : 'all') as BatchStatus;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [generateOpen, setGenerateOpen] = useState(false);
    const [expandedBatchId, setExpandedBatchId] = useState<number | null>(null);
    const [loadedDetails, setLoadedDetails] = useState<Record<number, DmDisbursementDetailRow[]>>({});
    const [loadingBatchId, setLoadingBatchId] = useState<number | null>(null);
    const [modalBatch, setModalBatch] = useState<DmDisbursementBatchRow | null>(null);
    const [updatingDetailId, setUpdatingDetailId] = useState<number | null>(null);
    const [selectedDetailIds, setSelectedDetailIds] = useState<number[]>([]);

    const kpi = useMemo(() => {
        const totalBatches =
            batch_summary
                ? Object.values(batch_summary).reduce((a, b) => a + Number(b || 0), 0)
                : pagination?.total ?? rows.length;
        const pendingAmt =
            payout_summary?.pending ??
            rows.filter((r) => r.status === 'pending').reduce((a, r) => a + Number(r.total_amount || 0), 0);
        const completedAmt =
            payout_summary?.completed ??
            rows.filter((r) => r.status === 'completed').reduce((a, r) => a + Number(r.total_amount || 0), 0);
        const canceledAmt =
            payout_summary?.canceled ??
            rows.filter((r) => r.status === 'canceled').reduce((a, r) => a + Number(r.total_amount || 0), 0);
        return { totalBatches, pendingAmt, completedAmt, canceledAmt };
    }, [batch_summary, payout_summary, pagination, rows]);

    const applyFilter = (next: { tab?: BatchStatus; search?: string; page?: number }) => {
        const targetTab = next.tab ?? activeTab;
        router.get(
            '/admin/transactions/dm-disbursement/list',
            {
                status: targetTab,
                search: (next.search ?? search) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const fetchBatchDetails = async (batch: DmDisbursementBatchRow): Promise<DmDisbursementDetailRow[]> => {
        if (batch.details && batch.details.length > 0) {
            setLoadedDetails((prev) => ({ ...prev, [batch.id]: batch.details! }));
            return batch.details;
        }
        if (loadedDetails[batch.id]) return loadedDetails[batch.id];

        setLoadingBatchId(batch.id);
        try {
            const { data } = await axios.get<{
                details?: DmDisbursementDetailRow[];
                disbursement?: { details?: DmDisbursementDetailRow[] };
                disbursement_delivery_mans?: { data?: DmDisbursementDetailRow[] } | DmDisbursementDetailRow[];
            }>(`/admin/transactions/dm-disbursement/details/${batch.id}`, {
                headers: { Accept: 'application/json' },
            });
            const list =
                data.details ??
                data.disbursement?.details ??
                (Array.isArray(data.disbursement_delivery_mans)
                    ? data.disbursement_delivery_mans
                    : data.disbursement_delivery_mans?.data) ??
                [];
            setLoadedDetails((prev) => ({ ...prev, [batch.id]: list }));
            return list;
        } catch (err) {
            toast.error('Unable to load batch details', extractAxiosError(err, 'Could not fetch DM disbursement rows.'));
            return [];
        } finally {
            setLoadingBatchId(null);
        }
    };

    const handleToggleExpand = async (batch: DmDisbursementBatchRow) => {
        if (expandedBatchId === batch.id) {
            setExpandedBatchId(null);
            return;
        }
        setExpandedBatchId(batch.id);
        await fetchBatchDetails(batch);
    };

    const handleOpenModal = async (batch: DmDisbursementBatchRow) => {
        setModalBatch(batch);
        setSelectedDetailIds([]);
        await fetchBatchDetails(batch);
    };

    const handleGenerateBatch = async () => {
        try {
            const { data } = await axios.post<{ message?: string }>('/admin/transactions/dm-disbursement/generate');
            toast.success('DM disbursement batch generated', data?.message ?? 'Payable deliveryman earnings queued.');
            router.reload();
        } catch (err) {
            toast.error('Generation failed', extractAxiosError(err, 'No eligible deliverymen met the minimum threshold.'));
            throw err;
        }
    };

    const updateDetailStatus = async (batchId: number, detailId: number, nextStatus: DetailActionStatus) => {
        setUpdatingDetailId(detailId);
        try {
            await axios.post(`/admin/transactions/dm-disbursement/change-status/${detailId}/${nextStatus}`);
            setLoadedDetails((prev) => ({
                ...prev,
                [batchId]: (prev[batchId] ?? []).map((d) => (d.id === detailId ? { ...d, status: nextStatus } : d)),
            }));
            toast.success('Payout status updated', `Row #${detailId} marked as ${nextStatus}.`);
            router.reload({ only: ['disbursements', 'batches', 'batch_summary', 'payout_summary'] });
        } catch (err) {
            toast.error('Status update rejected', extractAxiosError(err, 'Unable to update DM payout status.'));
        } finally {
            setUpdatingDetailId(null);
        }
    };

    const bulkUpdateModalStatus = async (batch: DmDisbursementBatchRow, nextStatus: DetailActionStatus) => {
        if (selectedDetailIds.length === 0) return;
        const rowsInModal = loadedDetails[batch.id] ?? batch.details ?? [];
        const selectedRows = rowsInModal.filter((d) => selectedDetailIds.includes(d.id));
        const dmIds = selectedRows.map((d) => d.delivery_man_id).filter((x): x is number => typeof x === 'number');

        try {
            await axios.post('/admin/transactions/dm-disbursement/status', {
                disbursement_id: batch.id,
                detail_ids: selectedDetailIds,
                delivery_man_ids: dmIds,
                status: nextStatus,
            });
            setLoadedDetails((prev) => ({
                ...prev,
                [batch.id]: (prev[batch.id] ?? []).map((d) =>
                    selectedDetailIds.includes(d.id) ? { ...d, status: nextStatus } : d,
                ),
            }));
            setSelectedDetailIds([]);
            toast.success('Bulk payout status updated', `${selectedRows.length} DM payouts marked as ${nextStatus}.`);
            router.reload();
        } catch (err) {
            toast.error('Bulk update failed', extractAxiosError(err, 'Unable to update selected DM payouts.'));
        }
    };

    const columns: ColumnDef<DmDisbursementBatchRow>[] = [
        {
            id: 'title',
            header: 'Batch',
            accessor: (b) => (
                <div className="flex items-start gap-2">
                    <button
                        type="button"
                        onClick={() => void handleToggleExpand(b)}
                        className="mt-0.5 rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        title="Expand batch rows"
                    >
                        {expandedBatchId === b.id ? (
                            <ChevronDown className="h-4 w-4 text-teal-700" />
                        ) : (
                            <ChevronRight className="h-4 w-4" />
                        )}
                    </button>
                    <div>
                        <p className="font-semibold text-slate-900">
                            #{b.id} · {b.title}
                        </p>
                        {b.description && <p className="text-xs text-slate-500 max-w-md truncate">{b.description}</p>}
                    </div>
                </div>
            ),
        },
        {
            id: 'total_amount',
            header: 'Batch Total',
            align: 'right',
            accessor: (b) => <span className="font-semibold tabular-nums text-slate-900">{formatCurrency(b.total_amount)}</span>,
        },
        {
            id: 'details_count',
            header: 'Riders',
            align: 'center',
            accessor: (b) => (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 tabular-nums">
                    {b.details_count ?? b.details?.length ?? '—'}
                </span>
            ),
        },
        {
            id: 'created_at',
            header: 'Created At',
            accessor: (b) => <span className="text-xs text-slate-500">{formatDateTime(b.created_at)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (b) => <StatusBadge status={b.status} />,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (b) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => void handleOpenModal(b)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Eye className="h-3.5 w-3.5" />
                        Details
                    </button>
                    <a
                        href={`/admin/transactions/dm-disbursement/export/${b.id}/excel`}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        XLSX
                    </a>
                </div>
            ),
        },
    ];

    const renderDetailTable = (batch: DmDisbursementBatchRow, detailList: DmDisbursementDetailRow[], allowSelect = false) => {
        if (loadingBatchId === batch.id && detailList.length === 0) {
            return <p className="py-6 text-center text-xs text-slate-500">Loading deliveryman disbursement rows...</p>;
        }
        if (detailList.length === 0) {
            return <p className="py-6 text-center text-xs text-slate-500">No deliveryman payout rows found in this batch.</p>;
        }

        return (
            <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                        <tr>
                            {allowSelect && (
                                <th className="w-8 px-3 py-2.5 text-left">
                                    <input
                                        type="checkbox"
                                        checked={detailList.length > 0 && detailList.every((d) => selectedDetailIds.includes(d.id))}
                                        onChange={(e) =>
                                            setSelectedDetailIds(e.target.checked ? detailList.map((d) => d.id) : [])
                                        }
                                        className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                                    />
                                </th>
                            )}
                            <th className="px-3 py-2.5 text-left">Deliveryman</th>
                            <th className="px-3 py-2.5 text-left">Payment Method</th>
                            <th className="px-3 py-2.5 text-right">Amount</th>
                            <th className="px-3 py-2.5 text-left">Status</th>
                            <th className="px-3 py-2.5 text-right">Set Status</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white">
                        {detailList.map((d) => {
                            const dm = getDm(d);
                            const dmId = dm?.id ?? d.delivery_man_id;
                            return (
                                <tr key={d.id} className="hover:bg-slate-50/70">
                                    {allowSelect && (
                                        <td className="px-3 py-2.5">
                                            <input
                                                type="checkbox"
                                                checked={selectedDetailIds.includes(d.id)}
                                                onChange={() =>
                                                    setSelectedDetailIds((prev) =>
                                                        prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id],
                                                    )
                                                }
                                                className="h-3.5 w-3.5 rounded border-slate-300 text-teal-700"
                                            />
                                        </td>
                                    )}
                                    <td className="px-3 py-2.5">
                                        {dmId ? (
                                            <Link
                                                href={`/admin/users/delivery-man/view/${dmId}`}
                                                className="font-semibold text-slate-900 hover:text-teal-700"
                                            >
                                                {getDmLabel(d)}
                                            </Link>
                                        ) : (
                                            <span className="font-semibold text-slate-900">{getDmLabel(d)}</span>
                                        )}
                                        <p className="text-[11px] text-slate-500">
                                            Row #{d.id}
                                            {dm?.phone ? ` · ${dm.phone}` : ''}
                                            {dm?.zone?.name ? ` · ${dm.zone.name}` : ''}
                                        </p>
                                    </td>
                                    <td className="px-3 py-2.5 text-slate-700">{getMethodLabel(d)}</td>
                                    <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-slate-900">
                                        {formatCurrency(d.disbursement_amount)}
                                    </td>
                                    <td className="px-3 py-2.5">
                                        <StatusBadge status={d.status} />
                                    </td>
                                    <td className="px-3 py-2.5 text-right">
                                        <div className="inline-flex items-center gap-1">
                                            {(['pending', 'completed', 'canceled'] as DetailActionStatus[]).map((st) => {
                                                const active = d.status === st;
                                                const cls =
                                                    st === 'completed'
                                                        ? active
                                                            ? 'bg-emerald-600 text-white'
                                                            : 'border border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                                        : st === 'canceled'
                                                          ? active
                                                              ? 'bg-rose-600 text-white'
                                                              : 'border border-rose-200 text-rose-700 hover:bg-rose-50'
                                                          : active
                                                            ? 'bg-amber-500 text-white'
                                                            : 'border border-amber-200 text-amber-700 hover:bg-amber-50';
                                                return (
                                                    <button
                                                        key={st}
                                                        type="button"
                                                        disabled={active || updatingDetailId === d.id}
                                                        onClick={() => void updateDetailStatus(batch.id, d.id, st)}
                                                        className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize disabled:opacity-60 ${cls}`}
                                                    >
                                                        {st}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        );
    };

    const expandedBatch = expandedBatchId ? rows.find((b) => b.id === expandedBatchId) ?? null : null;
    const modalDetails = modalBatch ? loadedDetails[modalBatch.id] ?? modalBatch.details ?? [] : [];

    return (
        <div className="space-y-5">
            {/* KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total DM Runs</span>
                        <Layers className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{kpi.totalBatches}</p>
                    {typeof min_amount === 'number' && (
                        <p className="mt-0.5 text-xs text-slate-500">Min threshold: {formatCurrency(min_amount)}</p>
                    )}
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Pending Payouts</span>
                        <Clock className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-amber-600">{formatCurrency(kpi.pendingAmt)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Awaiting transfer</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Released to Riders</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">{formatCurrency(kpi.completedAmt)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Completed settlements</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Canceled Amount</span>
                        <XCircle className="h-4 w-4 text-rose-500" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-rose-600">{formatCurrency(kpi.canceledAmt)}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Released back to wallets</p>
                </div>
            </div>

            {/* Tabs + Generate Button */}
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
                <button
                    type="button"
                    onClick={() => setGenerateOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 shadow-xs"
                >
                    <Play className="h-3.5 w-3.5" />
                    Generate DM Disbursement Batch
                </button>
            </div>

            {/* Table */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search DM disbursement batch...',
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
                    icon: <Truck className="h-8 w-8" />,
                    title: 'No deliveryman disbursement batches',
                    description: 'Generate a DM disbursement batch to settle rider earnings.',
                }}
            />

            {/* Expandable Detail Panel */}
            {expandedBatch && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h3 className="text-sm font-semibold text-slate-900">
                                Expanded Batch #{expandedBatch.id} — {expandedBatch.title}
                            </h3>
                            <p className="text-xs text-slate-500">
                                Update individual deliveryman payout statuses or export this batch.
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            <a
                                href={`/admin/transactions/dm-disbursement/export/${expandedBatch.id}/excel`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Download className="h-3.5 w-3.5" />
                                XLSX
                            </a>
                            <a
                                href={`/admin/transactions/dm-disbursement/export/${expandedBatch.id}/csv`}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Download className="h-3.5 w-3.5" />
                                CSV
                            </a>
                            <button
                                type="button"
                                onClick={() => setExpandedBatchId(null)}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Collapse
                            </button>
                        </div>
                    </div>
                    {renderDetailTable(
                        expandedBatch,
                        loadedDetails[expandedBatch.id] ?? expandedBatch.details ?? [],
                        false,
                    )}
                </div>
            )}

            {/* Modal Detail View */}
            {modalBatch && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-slate-200 bg-white shadow-xl">
                        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-6 py-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-base font-semibold text-slate-900">
                                        DM Batch #{modalBatch.id} · {modalBatch.title}
                                    </h3>
                                    <StatusBadge status={modalBatch.status} />
                                </div>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Total: {formatCurrency(modalBatch.total_amount)} · Created {formatDateTime(modalBatch.created_at)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setModalBatch(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50 px-6 py-2.5">
                            <div className="flex items-center gap-2">
                                {selectedDetailIds.length > 0 ? (
                                    <>
                                        <span className="text-xs font-semibold text-teal-800">
                                            {selectedDetailIds.length} selected:
                                        </span>
                                        {(['pending', 'completed', 'canceled'] as DetailActionStatus[]).map((st) => (
                                            <button
                                                key={st}
                                                type="button"
                                                onClick={() => void bulkUpdateModalStatus(modalBatch, st)}
                                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold capitalize text-slate-700 hover:bg-slate-100"
                                            >
                                                Mark {st}
                                            </button>
                                        ))}
                                    </>
                                ) : (
                                    <span className="text-xs text-slate-500">Select rows to bulk update rider payout statuses.</span>
                                )}
                            </div>
                            <div className="flex items-center gap-2">
                                <a
                                    href={`/admin/transactions/dm-disbursement/export/${modalBatch.id}/excel`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    XLSX
                                </a>
                                <a
                                    href={`/admin/transactions/dm-disbursement/export/${modalBatch.id}/csv`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    CSV
                                </a>
                                <a
                                    href={`/admin/transactions/dm-disbursement/export/${modalBatch.id}/pdf`}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                >
                                    <Download className="h-3.5 w-3.5" />
                                    PDF
                                </a>
                            </div>
                        </div>

                        <div className="overflow-y-auto p-6">
                            {renderDetailTable(modalBatch, modalDetails, true)}
                        </div>
                    </div>
                </div>
            )}

            {/* Generate Batch ConfirmModal */}
            <ConfirmModal
                open={generateOpen}
                onOpenChange={setGenerateOpen}
                title="Generate DM Disbursement Batch?"
                description="This will evaluate all active panel-managed deliverymen whose withdrawable balance meets the minimum threshold and create a new disbursement batch."
                confirmLabel="Generate Batch"
                tone="primary"
                onConfirm={handleGenerateBatch}
            />
        </div>
    );
}

export default function DmDisbursements(props: DmDisbursementsProps) {
    return (
        <AdminShell
            title="Deliveryman Disbursements"
            subtitle="Auto-generate deliveryman payout batches, manage settlement status transitions, and export batch ledgers."
        >
            <Head title="Deliveryman Disbursements" />
            <DmDisbursementsContent {...props} />
        </AdminShell>
    );
}
