import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Boxes, CheckCircle2, Flame, Pencil, Plus, Trash2, X, Zap } from 'lucide-react';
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

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface FlashSaleItemRow {
    id: number;
    flash_sale_id: number;
    item_id: number;
    stock: number;
    sold: number;
    available_stock: number;
    discount_type: 'percent' | 'amount' | string;
    discount: number;
    discount_amount: number;
    price: number;
    status: boolean;
    item?: {
        id: number;
        name: string;
        price: number;
        stock?: number;
        store?: { id: number; name: string } | null;
    } | null;
}

interface FlashSaleRow {
    id: number;
    title: string;
    is_publish: boolean;
    admin_discount_percentage: number;
    vendor_discount_percentage: number;
    start_date: string;
    end_date: string;
    items_count?: number;
    items?: FlashSaleItemRow[];
    translations?: TranslationEntry[];
}

interface FlashSalesProps {
    flashSales: Paginated<FlashSaleRow> | FlashSaleRow[];
    availableItems?: Array<{ id: number; name: string; price: number; stock?: number; store_name?: string | null }>;
    filters?: {
        search?: string;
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

function FlashSalesContent({ flashSales, availableItems = [], filters }: FlashSalesProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(flashSales);
    const pagination = !Array.isArray(flashSales) ? flashSales : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [adminPct, setAdminPct] = useState('50');
    const [vendorPct, setVendorPct] = useState('50');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    // Enrolled Items & Flash Stock Modal
    const [itemsModalSale, setItemsModalSale] = useState<FlashSaleRow | null>(null);
    const [newItemId, setNewItemId] = useState<string>(availableItems[0]?.id ? String(availableItems[0].id) : '');
    const [newStock, setNewStock] = useState('25');
    const [newDiscountType, setNewDiscountType] = useState<'percent' | 'amount'>('percent');
    const [newDiscount, setNewDiscount] = useState('20');
    const [itemBusy, setItemBusy] = useState(false);

    const splitSum = useMemo(() => {
        const a = Number(adminPct || 0);
        const v = Number(vendorPct || 0);
        return Math.round((a + v) * 100) / 100;
    }, [adminPct, vendorPct]);

    const splitValid = splitSum === 100 && Number(adminPct) >= 0 && Number(vendorPct) >= 0;

    const selectedCatalogItem = useMemo(
        () => availableItems.find((it) => String(it.id) === newItemId) ?? null,
        [availableItems, newItemId],
    );

    const previewFlashPrice = useMemo(() => {
        if (!selectedCatalogItem) return null;
        const base = Number(selectedCatalogItem.price || 0);
        const disc = Number(newDiscount || 0);
        if (newDiscountType === 'percent') {
            return Math.max(0, base - (base * disc) / 100);
        }
        return Math.max(0, base - disc);
    }, [selectedCatalogItem, newDiscount, newDiscountType]);

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/flash-sale/add-new', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setAdminPct('50');
        setVendorPct('50');
        setStartDate('');
        setEndDate('');
    };

    const startEdit = (row: FlashSaleRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.title;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
            }
        });
        setTitles(map);
        setAdminPct(String(row.admin_discount_percentage ?? 50));
        setVendorPct(String(row.vendor_discount_percentage ?? 50));
        setStartDate(row.start_date ? row.start_date.slice(0, 16) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 16) : '');
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Flash sale title required', 'Enter a title in the primary language tab.');
            return;
        }
        if (!splitValid) {
            toast.error('Invalid discount split', `Admin % (${adminPct}) + Store % (${vendorPct}) must equal 100%.`);
            return;
        }
        if (!startDate || !endDate) {
            toast.error('Schedule required', 'Select start and end date/time.');
            return;
        }
        if (endDate <= startDate) {
            toast.error('Invalid schedule', 'End date/time must be after start date/time.');
            return;
        }

        const payload = {
            title: defaultTitle,
            lang: locales.map((l) => l.code),
            title_translations: locales.map((l) => titles[l.code] ?? (l.code === primaryCode ? defaultTitle : '')),
            admin_discount_percentage: Number(adminPct),
            vendor_discount_percentage: Number(vendorPct),
            start_date: startDate,
            end_date: endDate,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/flash-sale/update/${editingId}`, payload);
                toast.success('Flash sale updated');
            } else {
                await axios.post('/admin/flash-sale/store', payload);
                toast.success('Flash sale created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save flash sale.'));
        } finally {
            setSaving(false);
        }
    };

    const refreshModalSale = (pageProps: unknown, saleId: number) => {
        const list = unwrapRows((pageProps as FlashSalesProps).flashSales);
        setItemsModalSale(list.find((s) => s.id === saleId) ?? null);
    };

    const handleAddProduct = async (e: FormEvent) => {
        e.preventDefault();
        if (!itemsModalSale || !newItemId) return;
        const qty = Number(newStock);
        const disc = Number(newDiscount);
        if (!Number.isFinite(qty) || qty < 1) {
            toast.error('Invalid stock', 'Flash stock must be at least 1.');
            return;
        }
        if (!Number.isFinite(disc) || disc <= 0) {
            toast.error('Invalid discount', 'Discount must be greater than 0.');
            return;
        }

        setItemBusy(true);
        try {
            await axios.post(`/admin/flash-sale/add-product/${itemsModalSale.id}`, {
                item_id: Number(newItemId),
                stock: qty,
                discount_type: newDiscountType,
                discount: disc,
            });
            toast.success('Item added to flash sale');
            router.reload({
                onSuccess: (page) => refreshModalSale(page.props, itemsModalSale.id),
            });
        } catch (err) {
            toast.error('Unable to add item', extractAxiosError(err, 'Check item stock and discount.'));
        } finally {
            setItemBusy(false);
        }
    };

    const handleRemoveProduct = async (flashSaleId: number, rowId: number) => {
        setItemBusy(true);
        try {
            await axios.delete(`/admin/flash-sale/delete-product/${rowId}`);
            toast.success('Item removed from flash sale');
            router.reload({
                onSuccess: (page) => refreshModalSale(page.props, flashSaleId),
            });
        } catch (err) {
            toast.error('Remove failed', extractAxiosError(err, 'Unable to remove item.'));
        } finally {
            setItemBusy(false);
        }
    };

    const columns: ColumnDef<FlashSaleRow>[] = [
        {
            id: 'title',
            header: 'Flash Sale',
            accessor: (f) => (
                <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-amber-50 text-amber-600 shrink-0">
                        <Zap className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="font-semibold text-slate-900">{f.title}</p>
                        <p className="text-xs text-slate-500 tabular-nums">
                            Admin {f.admin_discount_percentage}% · Store {f.vendor_discount_percentage}%
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'schedule',
            header: 'Active Window',
            accessor: (f) => (
                <div className="text-xs tabular-nums">
                    <p className="font-medium text-slate-800">{formatDateTime(f.start_date)}</p>
                    <p className="text-slate-400">to {formatDateTime(f.end_date)}</p>
                </div>
            ),
        },
        {
            id: 'items',
            header: 'Enrolled Items',
            align: 'center',
            accessor: (f) => {
                const count = f.items?.length ?? f.items_count ?? 0;
                return (
                    <button
                        type="button"
                        onClick={() => setItemsModalSale(f)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                        <Boxes className="h-3.5 w-3.5" />
                        {count} Item{count === 1 ? '' : 's'}
                    </button>
                );
            },
        },
        {
            id: 'publish',
            header: 'Published',
            accessor: (f) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(f.is_publish)}
                        label={`Publish flash sale ${f.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/flash-sale/publish/${f.id}`, { is_publish: next ? 1 : 0 });
                            toast.success(next ? 'Flash sale published' : 'Flash sale unpublished');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={f.is_publish ? 'approved' : 'pending'} label={f.is_publish ? 'Published' : 'Draft'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (f) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setItemsModalSale(f)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                        Manage Stock
                    </button>
                    <button
                        type="button"
                        onClick={() => startEdit(f)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(f.id)}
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
                    title={editingId ? 'Edit Flash Sale' : 'Create Flash Sale'}
                    description="Configure limited-time flash deals and the discount cost-sharing ratio between Admin and Store."
                    columns={2}
                >
                    <div className="md:col-span-2">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField name={`title_${loc.code}`} label={`Flash Sale Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                    <input
                                        id={`title_${loc.code}`}
                                        type="text"
                                        value={titles[loc.code] ?? ''}
                                        onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                        placeholder="e.g. 12.12 Midnight Flash Deals"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="admin_discount_percentage" label="Admin Discount Share (%)" required>
                        <input
                            id="admin_discount_percentage"
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            required
                            value={adminPct}
                            onChange={(e) => {
                                const val = e.target.value;
                                setAdminPct(val);
                                const num = Number(val);
                                if (Number.isFinite(num) && num >= 0 && num <= 100) {
                                    setVendorPct(String(100 - num));
                                }
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="vendor_discount_percentage" label="Store Discount Share (%)" required>
                        <input
                            id="vendor_discount_percentage"
                            type="number"
                            min="0"
                            max="100"
                            step="1"
                            required
                            value={vendorPct}
                            onChange={(e) => setVendorPct(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <div className="md:col-span-2">
                        <div
                            className={`flex items-center justify-between rounded-lg border px-3.5 py-2 text-xs font-medium ${
                                splitValid
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-rose-200 bg-rose-50 text-rose-800'
                            }`}
                        >
                            <span className="inline-flex items-center gap-1.5">
                                {splitValid ? <CheckCircle2 className="h-4 w-4" /> : <Flame className="h-4 w-4" />}
                                Discount Cost Split: Admin {adminPct || 0}% + Store {vendorPct || 0}% ={' '}
                                <strong className="tabular-nums">{splitSum}%</strong>
                            </span>
                            <span>{splitValid ? 'Valid 100% split' : 'Must equal exactly 100%'}</span>
                        </div>
                    </div>

                    <FormField name="start_date" label="Start Date & Time" required>
                        <input
                            id="start_date"
                            type="datetime-local"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="end_date" label="End Date & Time" required>
                        <input
                            id="end_date"
                            type="datetime-local"
                            required
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={saving || !splitValid}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {saving ? 'Saving...' : editingId ? 'Update Flash Sale' : 'Create Flash Sale'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search flash sales...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val);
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
                    icon: <Zap className="h-8 w-8" />,
                    title: 'No flash sales configured',
                    description: 'Create a flash sale and allocate discounted stock quotas to featured products.',
                }}
            />

            {/* Enrolled Items & Flash Stock Modal */}
            {itemsModalSale && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-3xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    Enrolled Items & Flash Stock — {itemsModalSale.title}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Split: Admin {itemsModalSale.admin_discount_percentage}% / Store {itemsModalSale.vendor_discount_percentage}%
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setItemsModalSale(null)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleAddProduct} className="mt-4 grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-5">
                            <div className="md:col-span-2">
                                <label className="mb-1 block text-xs font-medium text-slate-700">Select Item</label>
                                <select
                                    value={newItemId}
                                    onChange={(e) => setNewItemId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                >
                                    <option value="">Choose item...</option>
                                    {availableItems.map((it) => (
                                        <option key={it.id} value={it.id}>
                                            {it.name} ({formatCurrency(it.price)})
                                            {it.store_name ? ` — ${it.store_name}` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">Flash Stock</label>
                                <input
                                    type="number"
                                    min="1"
                                    max={selectedCatalogItem?.stock ?? undefined}
                                    value={newStock}
                                    onChange={(e) => setNewStock(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-slate-700">Discount</label>
                                <div className="flex gap-1">
                                    <select
                                        value={newDiscountType}
                                        onChange={(e) => setNewDiscountType(e.target.value as 'percent' | 'amount')}
                                        className="rounded-lg border border-slate-300 bg-white px-1.5 py-1.5 text-xs"
                                    >
                                        <option value="percent">%</option>
                                        <option value="amount">S$</option>
                                    </select>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0.01"
                                        value={newDiscount}
                                        onChange={(e) => setNewDiscount(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                                    />
                                </div>
                            </div>
                            <div className="flex flex-col justify-end">
                                <button
                                    type="submit"
                                    disabled={itemBusy || !newItemId}
                                    className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {itemBusy ? 'Adding...' : 'Add Item'}
                                </button>
                                {previewFlashPrice !== null && (
                                    <span className="mt-1 text-[11px] text-teal-800 tabular-nums">
                                        Flash price: {formatCurrency(previewFlashPrice)}
                                    </span>
                                )}
                            </div>
                        </form>

                        <div className="mt-4 max-h-72 overflow-y-auto rounded-lg border border-slate-200">
                            <table className="min-w-full divide-y divide-slate-200 text-xs">
                                <thead className="bg-slate-50 text-slate-500">
                                    <tr>
                                        <th className="px-3 py-2 text-left font-semibold">Item</th>
                                        <th className="px-3 py-2 text-right font-semibold">Flash Price</th>
                                        <th className="px-3 py-2 text-center font-semibold">Stock (Sold / Quota)</th>
                                        <th className="px-3 py-2 text-center font-semibold">Active</th>
                                        <th className="px-3 py-2 text-right font-semibold">Remove</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 bg-white">
                                    {(itemsModalSale.items ?? []).length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                                                No items enrolled in this flash sale yet.
                                            </td>
                                        </tr>
                                    ) : (
                                        (itemsModalSale.items ?? []).map((row) => (
                                            <tr key={row.id}>
                                                <td className="px-3 py-2">
                                                    <p className="font-semibold text-slate-900">
                                                        {row.item?.name ?? `Item #${row.item_id}`}
                                                    </p>
                                                    {row.item?.store && (
                                                        <p className="text-[11px] text-slate-500">{row.item.store.name}</p>
                                                    )}
                                                </td>
                                                <td className="px-3 py-2 text-right tabular-nums">
                                                    <p className="font-semibold text-teal-800">{formatCurrency(row.price)}</p>
                                                    <p className="text-[11px] text-slate-400">
                                                        -{row.discount_type === 'percent' ? `${row.discount}%` : formatCurrency(row.discount)}
                                                    </p>
                                                </td>
                                                <td className="px-3 py-2 text-center tabular-nums">
                                                    <span className="font-semibold">{row.sold}</span> / {row.stock}
                                                    <span className="ml-1 text-slate-400">({row.available_stock} left)</span>
                                                </td>
                                                <td className="px-3 py-2 text-center">
                                                    <StatusToggle
                                                        checked={Boolean(row.status)}
                                                        label={`Toggle flash item ${row.item?.name ?? row.item_id}`}
                                                        onToggle={async (next) => {
                                                            await axios.post(`/admin/flash-sale/status/${row.id}`, {
                                                                status: next ? 1 : 0,
                                                            });
                                                            toast.success('Flash item status updated');
                                                            router.reload({
                                                                onSuccess: (page) => refreshModalSale(page.props, itemsModalSale.id),
                                                            });
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-3 py-2 text-right">
                                                    <button
                                                        type="button"
                                                        disabled={itemBusy}
                                                        onClick={() => handleRemoveProduct(itemsModalSale.id, row.id)}
                                                        className="rounded-md border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>

                        <div className="mt-4 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setItemsModalSale(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Flash Sale"
                description="Delete this flash sale and remove all enrolled item quotas?"
                confirmLabel="Delete Flash Sale"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/flash-sale/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Flash sale deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function FlashSales(props: FlashSalesProps) {
    return (
        <AdminShell
            title="Flash Sales"
            subtitle="Configure time-boxed flash deals, Admin/Store discount splits, and item flash stock quotas."
        >
            <Head title="Flash Sales" />
            <FlashSalesContent {...props} />
        </AdminShell>
    );
}
