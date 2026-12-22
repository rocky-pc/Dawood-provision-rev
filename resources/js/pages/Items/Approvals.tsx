import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowRight,
    CheckCircle2,
    Clock,
    Eye,
    FileDiff,
    Package,
    Pencil,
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

interface DiffChangeRow {
    field?: string;
    label: string;
    kind?: 'text' | 'image' | 'edited' | string;
    from: string;
    to: string;
}

interface TempProductRow {
    id: number;
    item_id?: number | null;
    name: string;
    description?: string | null;
    price: number;
    discount?: number;
    discount_type?: string;
    stock?: number;
    is_rejected: boolean;
    is_update?: boolean;
    note?: string | null;
    image_full_url?: string | null;
    updated_at?: string | null;
    store_name?: string | null;
    category_name?: string | null;
    store?: { id: number; name: string; zone?: { id: number; name: string } | null } | null;
    category?: { id: number; name: string } | null;
}

interface ApprovalsProps {
    requests?: Paginated<TempProductRow> | TempProductRow[];
    items?: Paginated<TempProductRow> | TempProductRow[];
    selectedDiff?: {
        tempProduct: TempProductRow;
        liveItem?: TempProductRow | null;
        store?: { id: number; name: string } | null;
        isUpdate: boolean;
        changes: DiffChangeRow[];
    } | null;
    product?: TempProductRow | null;
    liveItem?: TempProductRow | null;
    changes?: DiffChangeRow[];
    isUpdate?: boolean;
    filters?: {
        search?: string;
        status?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[] | undefined): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function ApprovalsContent({
    requests,
    items,
    selectedDiff = null,
    product: propProduct = null,
    liveItem: propLiveItem = null,
    changes: propChanges = [],
    isUpdate: propIsUpdate = false,
    filters,
}: ApprovalsProps) {
    const toast = useToast();
    const source = requests ?? items;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const selectedProduct = selectedDiff?.tempProduct ?? propProduct;
    const liveItem = selectedDiff?.liveItem ?? propLiveItem;
    const changes = selectedDiff?.changes ?? propChanges;
    const isUpdate = selectedDiff?.isUpdate ?? propIsUpdate;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [approveTarget, setApproveTarget] = useState<TempProductRow | null>(null);
    const [denyTarget, setDenyTarget] = useState<TempProductRow | null>(null);

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/admin/item/requested/item/view',
            { search: val || undefined, page },
            { preserveState: true, replace: true },
        );
    };

    const computedChanges: DiffChangeRow[] =
        changes.length > 0
            ? changes
            : selectedProduct && liveItem
              ? ([
                    { label: 'Name', kind: 'text', from: liveItem.name, to: selectedProduct.name },
                    {
                        label: 'Description',
                        kind: 'text',
                        from: liveItem.description ?? '',
                        to: selectedProduct.description ?? '',
                    },
                    {
                        label: 'Unit Price',
                        kind: 'text',
                        from: formatCurrency(liveItem.price),
                        to: formatCurrency(selectedProduct.price),
                    },
                    {
                        label: 'Stock',
                        kind: 'text',
                        from: String(liveItem.stock ?? 0),
                        to: String(selectedProduct.stock ?? 0),
                    },
                ].filter((c) => c.from !== c.to))
              : [];

    const columns: ColumnDef<TempProductRow>[] = [
        {
            id: 'item',
            header: 'Submitted Product',
            accessor: (p) => (
                <div className="flex items-center gap-3">
                    {p.image_full_url ? (
                        <img src={p.image_full_url} alt={p.name} className="h-9 w-9 rounded-lg object-cover border border-slate-200" />
                    ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                            <Package className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <Link
                            href={`/admin/item/requested/item/view?id=${p.id}`}
                            className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                            {p.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                            {p.item_id ? `Update to Live Item #${p.item_id}` : 'New Product Request'}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Store',
            accessor: (p) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{p.store_name ?? p.store?.name ?? '—'}</p>
                    {p.store?.zone && <p className="text-slate-500">{p.store.zone.name}</p>}
                </div>
            ),
        },
        {
            id: 'price',
            header: 'Price',
            align: 'right',
            accessor: (p) => <span className="tabular-nums font-semibold">{formatCurrency(p.price)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (p) => (
                <div>
                    <StatusBadge status={p.is_rejected ? 'denied' : 'pending'} label={p.is_rejected ? 'Denied' : 'Pending'} />
                    {p.note && <p className="mt-1 text-[11px] text-rose-600 max-w-xs truncate">{p.note}</p>}
                </div>
            ),
        },
        {
            id: 'updated_at',
            header: 'Submitted',
            accessor: (p) => <span className="text-xs text-slate-500">{formatDateTime(p.updated_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Decision',
            align: 'right',
            accessor: (p) => (
                <div className="inline-flex items-center gap-1.5">
                    <Link
                        href={`/admin/item/requested/item/view?id=${p.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Inspect side-by-side diff"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setApproveTarget(p)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                    </button>
                    {!p.is_rejected && (
                        <button
                            type="button"
                            onClick={() => setDenyTarget(p)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                            <XCircle className="h-3.5 w-3.5" />
                            Deny
                        </button>
                    )}
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Side-by-Side Field Diff View when inspecting a TempProduct */}
            {selectedProduct && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                        <div className="flex items-center gap-3">
                            {selectedProduct.image_full_url ? (
                                <img
                                    src={selectedProduct.image_full_url}
                                    alt={selectedProduct.name}
                                    className="h-14 w-14 rounded-xl object-cover border border-slate-200"
                                />
                            ) : (
                                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                                    <FileDiff className="h-6 w-6" />
                                </div>
                            )}
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <h2 className="text-base font-bold text-slate-900">{selectedProduct.name}</h2>
                                    <StatusBadge
                                        status={selectedProduct.is_rejected ? 'denied' : 'pending'}
                                        label={selectedProduct.is_rejected ? 'Denied' : 'Awaiting Decision'}
                                    />
                                    <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800">
                                        {isUpdate || selectedProduct.item_id ? 'Edit to Live Item' : 'New Item Submission'}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-500 mt-1">
                                    Store: <strong>{selectedDiff?.store?.name ?? selectedProduct.store_name ?? selectedProduct.store?.name ?? '—'}</strong> · Price:{' '}
                                    <strong className="tabular-nums">{formatCurrency(selectedProduct.price)}</strong>
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Link
                                href={`/admin/item/edit/${selectedProduct.id}?temp_product=1`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit & Approve
                            </Link>
                            <button
                                type="button"
                                onClick={() => setApproveTarget(selectedProduct)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                            </button>
                            {!selectedProduct.is_rejected && (
                                <button
                                    type="button"
                                    onClick={() => setDenyTarget(selectedProduct)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                    <XCircle className="h-3.5 w-3.5" />
                                    Deny
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Side-by-Side Diff Table */}
                    {isUpdate || liveItem || computedChanges.length > 0 ? (
                        <div className="space-y-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                Side-by-Side Field Comparison (Published vs Requested)
                            </h3>
                            {computedChanges.length === 0 ? (
                                <p className="text-xs text-slate-500">No field differences detected against the live item.</p>
                            ) : (
                                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                                    {computedChanges.map((diff, idx) => (
                                        <div key={idx} className="grid grid-cols-1 md:grid-cols-12 gap-2 px-4 py-3 text-xs items-center">
                                            <div className="md:col-span-3 font-semibold text-slate-700">{diff.label}</div>
                                            {diff.kind === 'image' ? (
                                                <div className="md:col-span-9 flex items-center gap-4">
                                                    <img src={diff.from} alt="Published" className="h-12 w-12 rounded border border-slate-200 object-cover" />
                                                    <ArrowRight className="h-4 w-4 text-slate-400" />
                                                    <img src={diff.to} alt="Requested" className="h-12 w-12 rounded border border-teal-300 object-cover" />
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="md:col-span-4 rounded bg-rose-50/70 px-2.5 py-1.5 text-slate-700 line-through">
                                                        {diff.from || '—'}
                                                    </div>
                                                    <div className="hidden md:flex md:col-span-1 justify-center text-slate-400">
                                                        <ArrowRight className="h-3.5 w-3.5" />
                                                    </div>
                                                    <div className="md:col-span-4 rounded bg-emerald-50 px-2.5 py-1.5 font-medium text-emerald-900">
                                                        {diff.to || '—'}
                                                    </div>
                                                </>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                            {selectedProduct.description || 'No description provided for this new item submission.'}
                        </div>
                    )}
                </div>
            )}

            {/* Pending Queue Table */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search pending submissions...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Clock className="h-8 w-8" />,
                    title: 'No pending item requests',
                    description: 'Merchant product submissions awaiting admin review will appear here.',
                }}
            />

            <ConfirmModal
                open={approveTarget !== null}
                onOpenChange={(o) => !o && setApproveTarget(null)}
                title="Approve Product Request"
                description={`Approve "${approveTarget?.name ?? ''}"? ${
                    approveTarget?.item_id
                        ? 'This will overwrite the currently published live item.'
                        : 'This will publish the new product to the storefront.'
                }`}
                confirmLabel="Approve & Publish"
                tone="primary"
                onConfirm={async () => {
                    if (!approveTarget) return;
                    try {
                        await axios.post(`/admin/item/approved/${approveTarget.id}`);
                        toast.success('Product approved');
                        router.reload();
                    } catch (err) {
                        toast.error('Approval failed', extractAxiosError(err, 'Unable to approve item.'));
                    }
                }}
            />

            <ConfirmModal
                open={denyTarget !== null}
                onOpenChange={(o) => !o && setDenyTarget(null)}
                title="Deny Product Request"
                description={`Enter a rejection reason for "${denyTarget?.name ?? ''}" so the vendor can revise and resubmit.`}
                confirmLabel="Deny Request"
                tone="danger"
                requireReason
                reasonLabel="Rejection Reason"
                onConfirm={async (reason) => {
                    if (!denyTarget) return;
                    try {
                        await axios.post(`/admin/item/deny/${denyTarget.id}`, { note: reason });
                        toast.success('Product request denied');
                        router.reload();
                    } catch (err) {
                        toast.error('Deny failed', extractAxiosError(err, 'Unable to deny item.'));
                    }
                }}
            />
        </div>
    );
}

export default function Approvals(props: ApprovalsProps) {
    return (
        <AdminShell
            title="Pending Item Approvals"
            subtitle="Review merchant TempProduct submissions with side-by-side field comparisons."
        >
            <Head title="Item Approvals" />
            <ApprovalsContent {...props} />
        </AdminShell>
    );
}
