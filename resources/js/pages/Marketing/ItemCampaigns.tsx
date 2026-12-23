import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface ItemCampaignRow {
    id: number;
    title: string;
    description?: string | null;
    image?: string | null;
    image_full_url?: string | null;
    store_id: number;
    category_id?: number | null;
    price: number;
    discount: number;
    discount_type: 'percent' | 'amount' | string;
    stock?: number | null;
    maximum_cart_quantity?: number | null;
    veg?: boolean;
    start_date?: string | null;
    end_date?: string | null;
    start_time?: string | null;
    end_time?: string | null;
    status: boolean;
    store?: { id: number; name: string } | null;
    category?: { id: number; name: string } | null;
    translations?: TranslationEntry[];
}

interface ItemCampaignsProps {
    campaigns: Paginated<ItemCampaignRow> | ItemCampaignRow[];
    stores?: Array<{ id: number; name: string }>;
    categories?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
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

function ItemCampaignsContent({ campaigns, stores = [], categories = [], filters }: ItemCampaignsProps) {
    const toast = useToast();
    const { languages, activeModule } = usePage<SharedPageProps>().props;
    const isFood = activeModule?.module_type === 'food';
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(campaigns);
    const pagination = !Array.isArray(campaigns) ? campaigns : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [storeId, setStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [categoryId, setCategoryId] = useState<string>(categories[0]?.id ? String(categories[0].id) : '');
    const [price, setPrice] = useState('12.00');
    const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
    const [discount, setDiscount] = useState('10');
    const [stock, setStock] = useState('100');
    const [maxCartQty, setMaxCartQty] = useState('5');
    const [veg, setVeg] = useState(false);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [startTime, setStartTime] = useState('08:00');
    const [endTime, setEndTime] = useState('22:00');
    const [imageFile, setImageFile] = useState<File | null>(null);

    const applyFilters = (next: { search?: string; store_id?: string; page?: number }) => {
        const targetStore = next.store_id ?? storeFilter;
        router.get(
            '/admin/campaign/item/list',
            {
                search: (next.search ?? search) || undefined,
                store_id: targetStore || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setDescriptions({});
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setCategoryId(categories[0]?.id ? String(categories[0].id) : '');
        setPrice('12.00');
        setDiscountType('percent');
        setDiscount('10');
        setStock('100');
        setMaxCartQty('5');
        setVeg(false);
        setStartDate('');
        setEndDate('');
        setStartTime('08:00');
        setEndTime('22:00');
        setImageFile(null);
    };

    const startEdit = (row: ItemCampaignRow) => {
        setEditingId(row.id);
        const titleMap: Record<string, string> = {};
        const descMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                titleMap[loc.code] = row.title;
                descMap[loc.code] = row.description ?? '';
            } else {
                titleMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
                descMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setTitles(titleMap);
        setDescriptions(descMap);
        setStoreId(String(row.store_id ?? ''));
        setCategoryId(row.category_id ? String(row.category_id) : '');
        setPrice(String(row.price ?? 0));
        setDiscountType(row.discount_type === 'amount' ? 'amount' : 'percent');
        setDiscount(String(row.discount ?? 0));
        setStock(String(row.stock ?? 0));
        setMaxCartQty(String(row.maximum_cart_quantity ?? 1));
        setVeg(Boolean(row.veg));
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setStartTime((row.start_time ?? '08:00').slice(0, 5));
        setEndTime((row.end_time ?? '22:00').slice(0, 5));
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle || !storeId || !startDate || !endDate) {
            toast.error('Missing required fields', 'Provide title, store, start date, and end date.');
            return;
        }
        if (endDate < startDate) {
            toast.error('Invalid date range', 'End date must be on or after start date.');
            return;
        }
        if (!editingId && !imageFile) {
            toast.error('Item image required', 'Upload an item campaign image.');
            return;
        }

        const fd = new FormData();
        fd.append('title', defaultTitle);
        fd.append('description', (descriptions[primaryCode] ?? '').trim());
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', titles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
            fd.append('description_translations[]', descriptions[loc.code] ?? '');
        });
        fd.append('store_id', storeId);
        if (categoryId) fd.append('category_id', categoryId);
        fd.append('price', price || '0');
        fd.append('discount_type', discountType);
        fd.append('discount', discount || '0');
        fd.append('stock', stock || '0');
        fd.append('maximum_cart_quantity', maxCartQty || '1');
        fd.append('veg', veg ? '1' : '0');
        fd.append('start_date', startDate);
        fd.append('end_date', endDate);
        fd.append('start_time', startTime);
        fd.append('end_time', endTime);
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/campaign/item/update/${editingId}`, fd);
                toast.success('Item campaign updated');
            } else {
                await axios.post('/admin/campaign/store/item', fd);
                toast.success('Item campaign created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save item campaign.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<ItemCampaignRow>[] = [
        {
            id: 'title',
            header: 'Campaign Item',
            accessor: (c) => (
                <div className="flex items-center gap-3">
                    {c.image_full_url ? (
                        <img src={c.image_full_url} alt={c.title} className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-400 shrink-0">
                            <Package className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{c.title}</p>
                        <p className="text-xs text-slate-500">
                            {c.store?.name ?? `Store #${c.store_id}`}
                            {c.category ? ` · ${c.category.name}` : ''}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'price',
            header: 'Price & Discount',
            align: 'right',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    <p className="font-semibold text-slate-900">{formatCurrency(c.price)}</p>
                    <p className="text-teal-700">
                        -{c.discount_type === 'percent' ? `${c.discount}%` : formatCurrency(c.discount)}
                    </p>
                </div>
            ),
        },
        {
            id: 'schedule',
            header: 'Schedule',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    <p className="font-medium text-slate-800">
                        {c.start_date?.slice(0, 10) ?? '—'} → {c.end_date?.slice(0, 10) ?? '—'}
                    </p>
                    <p className="text-slate-500">
                        {(c.start_time ?? '00:00').slice(0, 5)} – {(c.end_time ?? '23:59').slice(0, 5)}
                    </p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(c.status)}
                        label={`Toggle item campaign ${c.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/campaign/status/item/${c.id}`, { status: next ? 1 : 0 });
                            toast.success('Item campaign status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={c.status ? 'approved' : 'denied'} label={c.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (c) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(c.id)}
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
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-xs">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => router.visit('/admin/campaign/basic/list')}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Basic Campaigns
                    </button>
                    <span className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white">
                        Item Campaigns
                    </span>
                </div>
                <a
                    href="/admin/campaign/item-campaign-export"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <Download className="h-3.5 w-3.5" />
                    Export XLSX
                </a>
            </div>

            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Edit Item Campaign' : 'Create Item Campaign'}
                    description="Launch limited-time promotional item offers tied to a specific merchant store."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <div className="grid gap-4 md:grid-cols-2">
                                    <FormField name={`title_${loc.code}`} label={`Item Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                        <input
                                            id={`title_${loc.code}`}
                                            type="text"
                                            value={titles[loc.code] ?? ''}
                                            onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="e.g. CNY Special Bento Box"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`desc_${loc.code}`} label={`Description (${loc.label})`}>
                                        <input
                                            id={`desc_${loc.code}`}
                                            type="text"
                                            value={descriptions[loc.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="Short promotional item notes"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="store_id" label="Store" required>
                        <select
                            id="store_id"
                            value={storeId}
                            onChange={(e) => setStoreId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select store</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="category_id" label="Category">
                        <select
                            id="category_id"
                            value={categoryId}
                            onChange={(e) => setCategoryId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select category</option>
                            {categories.map((cat) => (
                                <option key={cat.id} value={cat.id}>
                                    {cat.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="price" label="Price (S$)" required>
                        <input
                            id="price"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={price}
                            onChange={(e) => setPrice(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="discount_type" label="Discount Type">
                        <select
                            id="discount_type"
                            value={discountType}
                            onChange={(e) => setDiscountType(e.target.value as 'percent' | 'amount')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="percent">Percent (%)</option>
                            <option value="amount">Amount (S$)</option>
                        </select>
                    </FormField>

                    <FormField name="discount" label="Discount Value">
                        <input
                            id="discount"
                            type="number"
                            step="0.01"
                            min="0"
                            value={discount}
                            onChange={(e) => setDiscount(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="stock" label="Campaign Stock">
                        <input
                            id="stock"
                            type="number"
                            min="0"
                            value={stock}
                            onChange={(e) => setStock(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="start_date" label="Start Date" required>
                        <input
                            id="start_date"
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="end_date" label="End Date" required>
                        <input
                            id="end_date"
                            type="date"
                            required
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <div className="grid grid-cols-2 gap-2">
                        <FormField name="start_time" label="Start Time">
                            <input
                                id="start_time"
                                type="time"
                                value={startTime}
                                onChange={(e) => setStartTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="end_time" label="End Time">
                            <input
                                id="end_time"
                                type="time"
                                value={endTime}
                                onChange={(e) => setEndTime(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                    </div>

                    <FormField name="maximum_cart_quantity" label="Max Cart Qty">
                        <input
                            id="maximum_cart_quantity"
                            type="number"
                            min="1"
                            value={maxCartQty}
                            onChange={(e) => setMaxCartQty(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    {isFood && (
                        <FormField name="veg" label="Dietary Type">
                            <label className="mt-2 inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={veg}
                                    onChange={(e) => setVeg(e.target.checked)}
                                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                />
                                Vegetarian Item
                            </label>
                        </FormField>
                    )}

                    <FormField name="image" label="Item Image" required={!editingId} className={isFood ? '' : 'md:col-span-2'}>
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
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
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {saving ? 'Saving...' : editingId ? 'Update Item Campaign' : 'Add Item Campaign'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search item campaigns...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <select
                        value={storeFilter}
                        onChange={(e) => {
                            setStoreFilter(e.target.value);
                            applyFilters({ store_id: e.target.value });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="">All Stores</option>
                        {stores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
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
                    title: 'No item campaigns found',
                    description: 'Create promotional item campaigns with dedicated pricing and stock.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Item Campaign"
                description="Remove this promotional item campaign from the storefront?"
                confirmLabel="Delete Item Campaign"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/campaign/item/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Item campaign deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function ItemCampaigns(props: ItemCampaignsProps) {
    return (
        <AdminShell
            title="Item Campaigns"
            subtitle="Manage standalone promotional item offers with dedicated schedules, caps, and pricing."
        >
            <Head title="Item Campaigns" />
            <ItemCampaignsContent {...props} />
        </AdminShell>
    );
}
