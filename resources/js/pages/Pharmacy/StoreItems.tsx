import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { Building2, Download, Pencil, Pill, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface StoreOverrideRow {
    id: number;
    item_id: number;
    store_id: number;
    price: number;
    discount: number;
    discount_type: 'percent' | 'amount' | string;
    stock: number;
    status: boolean;
    item?: { id: number; name: string; price?: number } | null;
    store?: { id: number; name: string; zone?: { id: number; name: string } | null } | null;
    store_category?: { id: number; name: string } | null;
}

interface StoreItemsProps {
    storeItems: Paginated<StoreOverrideRow> | StoreOverrideRow[];
    masterItems?: Array<{ id: number; name: string; price: number }>;
    stores?: Array<{ id: number; name: string }>;
    storeCategories?: Array<{ id: number; name: string; store_id: number }>;
    filters?: {
        search?: string;
        item_id?: string | number | null;
        store_id?: string | number | null;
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

function StoreItemsContent({
    storeItems,
    masterItems = [],
    stores = [],
    storeCategories = [],
    filters,
}: StoreItemsProps) {
    const toast = useToast();
    const rows = unwrapRows(storeItems);
    const pagination = !Array.isArray(storeItems) ? storeItems : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [itemFilter, setItemFilter] = useState(filters?.item_id ? String(filters.item_id) : '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : '');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [itemId, setItemId] = useState(filters?.item_id ? String(filters.item_id) : masterItems[0]?.id ? String(masterItems[0].id) : '');
    const [storeId, setStoreId] = useState(stores[0]?.id ? String(stores[0].id) : '');
    const [storeCategoryId, setStoreCategoryId] = useState('');
    const [price, setPrice] = useState('');
    const [discount, setDiscount] = useState('0');
    const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
    const [stock, setStock] = useState('50');

    const applyFilters = (next: { search?: string; item_id?: string; store_id?: string; page?: number }) => {
        router.get(
            '/admin/pharmacy-item/store-items',
            {
                search: (next.search ?? search) || undefined,
                item_id: (next.item_id ?? itemFilter) || undefined,
                store_id: (next.store_id ?? storeFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setStoreCategoryId('');
        setPrice('');
        setDiscount('0');
        setDiscountType('percent');
        setStock('50');
    };

    const startEdit = (row: StoreOverrideRow) => {
        setEditingId(row.id);
        setItemId(String(row.item_id));
        setStoreId(String(row.store_id));
        setStoreCategoryId(row.store_category?.id ? String(row.store_category.id) : '');
        setPrice(String(row.price ?? 0));
        setDiscount(String(row.discount ?? 0));
        setDiscountType((row.discount_type as 'percent' | 'amount') || 'percent');
        setStock(String(row.stock ?? 0));
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!itemId || !storeId || !price) {
            toast.error('Required fields missing', 'Select a medicine, pharmacy store, and override price.');
            return;
        }

        const payload = {
            item_id: Number(itemId),
            store_id: Number(storeId),
            store_category_id: storeCategoryId ? Number(storeCategoryId) : null,
            price: Number(price),
            discount: Number(discount || 0),
            discount_type: discountType,
            stock: Number(stock || 0),
        };

        setSaving(true);
        try {
            await axios.post('/admin/pharmacy-item/store-item/save', payload);
            toast.success(editingId ? 'Store override updated' : 'Pharmacy store override saved');
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save store override.'));
        } finally {
            setSaving(false);
        }
    };

    const filteredStoreCats = storeCategories.filter((sc) => !storeId || String(sc.store_id) === storeId);

    const columns: ColumnDef<StoreOverrideRow>[] = [
        {
            id: 'item',
            header: 'Master Medicine',
            accessor: (r) => (
                <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                        <Pill className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="font-semibold text-slate-900">{r.item?.name ?? `Medicine #${r.item_id}`}</p>
                        {r.item?.price !== undefined && (
                            <p className="text-[11px] text-slate-500">Ref Price: {formatCurrency(r.item.price)}</p>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Pharmacy Store',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{r.store?.name ?? `Store #${r.store_id}`}</p>
                    {r.store?.zone && <p className="text-slate-500">{r.store.zone.name}</p>}
                </div>
            ),
        },
        {
            id: 'override_price',
            header: 'Store Price',
            align: 'right',
            accessor: (r) => (
                <div className="tabular-nums text-right">
                    <p className="font-semibold text-slate-900">{formatCurrency(r.price)}</p>
                    {Number(r.discount) > 0 && (
                        <p className="text-[11px] text-emerald-700">
                            -{r.discount}
                            {r.discount_type === 'percent' ? '%' : ' SGD'}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'stock',
            header: 'Stock',
            align: 'center',
            accessor: (r) => (
                <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        Number(r.stock) <= 10 ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'
                    }`}
                >
                    {r.stock ?? 0}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(r.status)}
                        label={`Toggle store override #${r.id}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/pharmacy-item/store-item/status/${r.id}`, { status: next ? 1 : 0 });
                                toast.success('Store item status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update status.'));
                            }
                        }}
                    />
                    <StatusBadge status={r.status ? 'online' : 'offline'} label={r.status ? 'Available' : 'Paused'} />
                </div>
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
                        onClick={() => startEdit(r)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? `Edit Store Pricing & Stock Override #${editingId}` : 'Assign Store Pricing & Stock Override'}
                    description="Override the reference price, discount, and live inventory for a specific pharmacy outlet."
                    columns={3}
                >
                    <FormField name="item_id" label="Master Medicine" required>
                        <select
                            id="item_id"
                            disabled={editingId !== null}
                            value={itemId}
                            onChange={(e) => setItemId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                        >
                            <option value="">Select master medicine...</option>
                            {masterItems.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name} (Ref {formatCurrency(m.price)})
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="store_id" label="Pharmacy Store" required>
                        <select
                            id="store_id"
                            disabled={editingId !== null}
                            value={storeId}
                            onChange={(e) => {
                                setStoreId(e.target.value);
                                setStoreCategoryId('');
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                        >
                            <option value="">Select store...</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="store_category_id" label="Store Category">
                        <select
                            id="store_category_id"
                            value={storeCategoryId}
                            onChange={(e) => setStoreCategoryId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">None</option>
                            {filteredStoreCats.map((sc) => (
                                <option key={sc.id} value={sc.id}>
                                    {sc.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="price" label="Override Price (SGD)" required>
                        <input
                            id="price"
                            type="number"
                            min="0"
                            step="0.01"
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="discount" label="Discount & Type">
                        <div className="flex gap-2">
                            <input
                                id="discount"
                                type="number"
                                min="0"
                                step="0.01"
                                value={discount}
                                onChange={(e) => setDiscount(e.target.value)}
                                className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                            />
                            <select
                                value={discountType}
                                onChange={(e) => setDiscountType(e.target.value as 'percent' | 'amount')}
                                aria-label="Discount type"
                                className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs"
                            >
                                <option value="percent">%</option>
                                <option value="amount">SGD</option>
                            </select>
                        </div>
                    </FormField>

                    <FormField name="stock" label="Store Stock Quantity" required>
                        <input
                            id="stock"
                            type="number"
                            min="0"
                            value={stock}
                            onChange={(e) => setStock(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <div className="md:col-span-3 flex items-center justify-end gap-2 pt-2">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Cancel Edit
                            </button>
                        )}
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            {saving ? 'Saving...' : editingId ? 'Update Override' : 'Add Store Override'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search medicine or store...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={itemFilter}
                            onChange={(e) => {
                                setItemFilter(e.target.value);
                                applyFilters({ item_id: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by medicine"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Medicines</option>
                            {masterItems.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.name}
                                </option>
                            ))}
                        </select>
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
                        {itemFilter && (
                            <a
                                href={`/admin/pharmacy-item/store-item/export/${itemFilter}/xlsx`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Export
                            </a>
                        )}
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
                    icon: <Building2 className="h-8 w-8" />,
                    title: 'No store medicine overrides',
                    description: 'Assign a master medicine to a pharmacy store above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Remove Store Override"
                description="Remove this medicine from the selected pharmacy store?"
                confirmLabel="Remove"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/pharmacy-item/store-item/delete/${deleteId}`);
                        toast.success('Store override removed');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to remove store override.'));
                    }
                }}
            />
        </div>
    );
}

export default function StoreItems(props: StoreItemsProps) {
    return (
        <AdminShell
            title="Pharmacy Store Overrides"
            subtitle="Configure store-specific medicine pricing, discounts, and inventory levels."
        >
            <Head title="Pharmacy Store Items" />
            <StoreItemsContent {...props} />
        </AdminShell>
    );
}
