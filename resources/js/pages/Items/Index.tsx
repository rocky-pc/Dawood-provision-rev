import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Boxes,
    Download,
    Eye,
    Layers,
    Package,
    Pencil,
    Plus,
    Sparkles,
    Trash2,
    Upload,
    X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated, SharedPageProps } from '@/types';

interface ItemVariation {
    type: string;
    price: number;
    stock?: number;
}

interface ItemRow {
    id: number;
    name: string;
    image?: string | null;
    image_full_url?: string | null;
    price: number;
    discount: number;
    discount_type: 'percent' | 'amount' | string;
    stock: number;
    status: boolean;
    is_new?: boolean;
    new_tag?: boolean;
    veg?: boolean;
    order_count?: number;
    variations?: ItemVariation[] | string | null;
    store?: { id: number; name: string } | null;
    category?: { id: number; name: string; parent?: { id: number; name: string } | null } | null;
    unit?: { id: number; unit: string } | null;
}

interface ItemsIndexProps {
    items: Paginated<ItemRow> | ItemRow[];
    stores?: Array<{ id: number; name: string }>;
    categories?: Array<{ id: number; name: string }>;
    pendingApprovalsCount?: number;
    filters?: {
        search?: string;
        store_id?: string | number | null;
        category_id?: string | number | null;
        status?: string;
    };
}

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

function parseVariations(raw: ItemVariation[] | string | null | undefined): ItemVariation[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const decoded = JSON.parse(raw);
        return Array.isArray(decoded) ? (decoded as ItemVariation[]) : [];
    } catch {
        return [];
    }
}

function ItemsIndexContent({ items, stores = [], categories = [], pendingApprovalsCount = 0, filters }: ItemsIndexProps) {
    const toast = useToast();
    const { activeModule } = usePage<SharedPageProps>().props;
    const hasStock = activeModule?.capabilities?.stock ?? true;

    const rows = unwrapRows(items);
    const pagination = !Array.isArray(items) ? items : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : '');
    const [categoryFilter, setCategoryFilter] = useState(filters?.category_id ? String(filters.category_id) : '');
    const [statusFilter, setStatusFilter] = useState(filters?.status ?? 'all');
    const [deleteId, setDeleteId] = useState<number | null>(null);

    // Quick Stock Modal
    const [stockTarget, setStockTarget] = useState<ItemRow | null>(null);
    const [quickStock, setQuickStock] = useState('0');
    const [quickVars, setQuickVars] = useState<ItemVariation[]>([]);
    const [savingStock, setSavingStock] = useState(false);

    const applyFilters = (next: {
        search?: string;
        store_id?: string;
        category_id?: string;
        status?: string;
        page?: number;
    }) => {
        router.get(
            '/admin/item/list',
            {
                search: (next.search ?? search) || undefined,
                store_id: (next.store_id ?? storeFilter) || undefined,
                category_id: (next.category_id ?? categoryFilter) || undefined,
                status: (next.status ?? statusFilter) !== 'all' ? next.status ?? statusFilter : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const openQuickStock = (item: ItemRow) => {
        const vars = parseVariations(item.variations);
        setStockTarget(item);
        setQuickStock(String(item.stock ?? 0));
        setQuickVars(vars.map((v) => ({ ...v, stock: v.stock ?? 0 })));
    };

    const submitQuickStock = async (e: FormEvent) => {
        e.preventDefault();
        if (!stockTarget) return;
        setSavingStock(true);
        try {
            const totalStock =
                quickVars.length > 0
                    ? quickVars.reduce((acc, v) => acc + Number(v.stock ?? 0), 0)
                    : Number(quickStock || 0);

            await axios.post('/admin/item/stock-update', {
                product_id: stockTarget.id,
                current_stock: totalStock,
                variations: quickVars,
            });
            toast.success('Stock updated', `${stockTarget.name} stock set to ${totalStock}.`);
            setStockTarget(null);
            router.reload();
        } catch (err) {
            toast.error('Stock update failed', extractAxiosError(err, 'Unable to update stock.'));
        } finally {
            setSavingStock(false);
        }
    };

    const columns: ColumnDef<ItemRow>[] = [
        {
            id: 'item',
            header: 'Product',
            accessor: (item) => (
                <div className="flex items-center gap-3">
                    {item.image_full_url ? (
                        <img
                            src={item.image_full_url}
                            alt={item.name}
                            className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                    ) : (
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                            <Package className="h-4 w-4" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <Link
                            href={`/admin/item/view/${item.id}`}
                            className="font-semibold text-slate-900 hover:text-teal-700 line-clamp-1"
                        >
                            {item.name}
                        </Link>
                        <p className="text-xs text-slate-500">
                            {item.category?.parent ? `${item.category.parent.name} › ` : ''}
                            {item.category?.name ?? 'Uncategorized'}
                            {item.unit?.unit ? ` · ${item.unit.unit}` : ''}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Store',
            accessor: (item) => <span className="text-xs font-medium text-slate-700">{item.store?.name ?? '—'}</span>,
        },
        {
            id: 'price',
            header: 'Price',
            align: 'right',
            accessor: (item) => (
                <div className="text-right tabular-nums">
                    <p className="font-semibold text-slate-900">{formatCurrency(item.price)}</p>
                    {Number(item.discount) > 0 && (
                        <p className="text-[11px] text-emerald-700">
                            -{item.discount}
                            {item.discount_type === 'percent' ? '%' : ' SGD'}
                        </p>
                    )}
                </div>
            ),
        },
        ...(hasStock
            ? [
                  {
                      id: 'stock',
                      header: 'Stock',
                      align: 'center' as const,
                      accessor: (item: ItemRow) => (
                          <button
                              type="button"
                              onClick={() => openQuickStock(item)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                                  Number(item.stock) <= 5
                                      ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                              }`}
                              title="Click to adjust stock"
                          >
                              <Boxes className="h-3 w-3" />
                              {item.stock ?? 0}
                          </button>
                      ),
                  },
              ]
            : []),
        {
            id: 'is_new',
            header: 'New Tag',
            align: 'center',
            accessor: (item) => {
                const isNew = Boolean(item.new_tag ?? item.is_new);
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <StatusToggle
                            checked={isNew}
                            label={`Toggle new tag for ${item.name}`}
                            onToggle={async (next) => {
                                try {
                                    await axios.post(`/admin/item/is-new/${item.id}`, { new_tag: next ? 1 : 0 });
                                    toast.success('New tag updated');
                                    router.reload();
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update new tag.'));
                                }
                            }}
                        />
                        {isNew && <Sparkles className="h-3.5 w-3.5 text-teal-600" />}
                    </div>
                );
            },
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (item) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(item.status)}
                        label={`Toggle status for ${item.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/item/status/${item.id}`, { status: next ? 1 : 0 });
                                toast.success('Item status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update item status.'));
                            }
                        }}
                    />
                    <StatusBadge status={item.status ? 'online' : 'offline'} label={item.status ? 'Active' : 'Hidden'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (item) => (
                <div className="inline-flex items-center gap-1.5">
                    <Link
                        href={`/admin/item/view/${item.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="View item details"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                        href={`/admin/item/edit/${item.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit item"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setDeleteId(item.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete item"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {pendingApprovalsCount > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-medium text-amber-900">
                        <strong>{pendingApprovalsCount}</strong> merchant item submission(s) waiting for approval.
                    </span>
                    <Link
                        href="/admin/item/requested/item/view"
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                        Review Queue
                    </Link>
                </div>
            )}

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search item name or SKU...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={storeFilter}
                            onChange={(e) => {
                                setStoreFilter(e.target.value);
                                applyFilters({ store_id: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by store"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Stores</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={categoryFilter}
                            onChange={(e) => {
                                setCategoryFilter(e.target.value);
                                applyFilters({ category_id: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by category"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Categories</option>
                            {categories.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                applyFilters({ status: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by status"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="all">All Status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Hidden</option>
                        </select>
                        <a
                            href="/admin/item/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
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
                              onPageChange: (p) => applyFilters({ page: p }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Package className="h-8 w-8" />,
                    title: 'No items found',
                    description: 'Add a product to this module or clear your active filters.',
                    action: (
                        <Link
                            href="/admin/item/add-new"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add New Item
                        </Link>
                    ),
                }}
            />

            {/* Quick Stock Modal */}
            {stockTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
                >
                    <form
                        onSubmit={submitQuickStock}
                        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4"
                    >
                        <div className="flex items-start justify-between">
                            <div>
                                <h3 className="text-base font-semibold text-slate-900">Quick Stock Update</h3>
                                <p className="text-xs text-slate-500 mt-0.5">{stockTarget.name}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setStockTarget(null)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {quickVars.length > 0 ? (
                            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                                <p className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
                                    <Layers className="h-3.5 w-3.5 text-teal-700" />
                                    Update stock per variation (total recalculates automatically):
                                </p>
                                {quickVars.map((v, idx) => (
                                    <div
                                        key={v.type}
                                        className="grid grid-cols-3 items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs"
                                    >
                                        <span className="font-semibold text-slate-800">{v.type}</span>
                                        <input
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={v.price}
                                            onChange={(e) => {
                                                const next = [...quickVars];
                                                next[idx] = { ...v, price: Number(e.target.value || 0) };
                                                setQuickVars(next);
                                            }}
                                            aria-label={`Price for ${v.type}`}
                                            className="rounded border border-slate-300 px-2 py-1 tabular-nums"
                                        />
                                        <input
                                            type="number"
                                            min="0"
                                            value={v.stock ?? 0}
                                            onChange={(e) => {
                                                const next = [...quickVars];
                                                next[idx] = { ...v, stock: Number(e.target.value || 0) };
                                                setQuickVars(next);
                                            }}
                                            aria-label={`Stock for ${v.type}`}
                                            className="rounded border border-slate-300 px-2 py-1 tabular-nums"
                                        />
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <div>
                                <label htmlFor="quick_stock_input" className="block text-xs font-medium text-slate-700 mb-1.5">
                                    Current Stock Quantity
                                </label>
                                <input
                                    id="quick_stock_input"
                                    type="number"
                                    min="0"
                                    value={quickStock}
                                    onChange={(e) => setQuickStock(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </div>
                        )}

                        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                onClick={() => setStockTarget(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingStock}
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingStock ? 'Updating...' : 'Save Stock'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Product"
                description="Are you sure you want to delete this item? Historical order records will remain intact."
                confirmLabel="Delete Item"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/item/delete/${deleteId}`);
                        toast.success('Item deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete item.'));
                    }
                }}
            />
        </div>
    );
}

export default function Index(props: ItemsIndexProps) {
    return (
        <AdminShell
            title="Item Catalog"
            subtitle="Manage store products, pricing, quick stock adjustments, and New badges."
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/admin/item/bulk-import"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Bulk Import
                    </Link>
                    <Link
                        href="/admin/item/add-new"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Add New Item
                    </Link>
                </div>
            }
        >
            <Head title="Items" />
            <ItemsIndexContent {...props} />
        </AdminShell>
    );
}
