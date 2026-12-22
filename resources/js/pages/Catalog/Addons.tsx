import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, FolderPlus, Pencil, Plus, Trash2, UtensilsCrossed } from 'lucide-react';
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

interface AddonCategoryRow {
    id: number;
    name: string;
    status: boolean;
    addons_count?: number;
    tax_vats?: Array<{ tax_id: number }>;
    translations?: TranslationEntry[];
}

interface AddonRow {
    id: number;
    name: string;
    price: number;
    store_id: number;
    addon_category_id?: number | null;
    status: boolean;
    store_name?: string | null;
    addon_category_name?: string | null;
    store?: { id: number; name: string } | null;
    addon_category?: { id: number; name: string } | null;
    tax_vats?: Array<{ tax_id: number }>;
    translations?: TranslationEntry[];
}

interface AddonsProps {
    addons: Paginated<AddonRow> | AddonRow[];
    addonCategories?: Paginated<AddonCategoryRow> | AddonCategoryRow[];
    stores?: Array<{ id: number; name: string }>;
    taxVats?: Array<{ id: number; name: string; tax_rate: number }>;
    productWiseTax?: boolean;
    categoryWiseTax?: boolean;
    activeTab?: 'addons' | 'categories';
    filters?: {
        search?: string;
        store_id?: string | number | null;
        tab?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[] | undefined): T[] {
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

function AddonsContent({
    addons,
    addonCategories,
    stores = [],
    taxVats = [],
    productWiseTax = false,
    categoryWiseTax = false,
    activeTab: initialTab,
    filters,
}: AddonsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const addonRows = unwrapRows(addons);
    const addonPagination = !Array.isArray(addons) ? addons : null;
    const categoryRows = unwrapRows(addonCategories);
    const categoryPagination = addonCategories && !Array.isArray(addonCategories) ? addonCategories : null;

    const [tab, setTab] = useState<'addons' | 'categories'>(
        filters?.tab === 'categories' || initialTab === 'categories' ? 'categories' : 'addons',
    );
    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');

    // Addon form state
    const [editingAddonId, setEditingAddonId] = useState<number | null>(null);
    const [deleteAddonId, setDeleteAddonId] = useState<number | null>(null);
    const [addonNames, setAddonNames] = useState<Record<string, string>>({});
    const [addonPrice, setAddonPrice] = useState('1.50');
    const [addonStoreId, setAddonStoreId] = useState(stores[0]?.id ? String(stores[0].id) : '');
    const [addonCatId, setAddonCatId] = useState(categoryRows[0]?.id ? String(categoryRows[0].id) : '');
    const [addonTaxIds, setAddonTaxIds] = useState<number[]>([]);
    const [savingAddon, setSavingAddon] = useState(false);

    // Addon category form state
    const [editingCatId, setEditingCatId] = useState<number | null>(null);
    const [deleteCatId, setDeleteCatId] = useState<number | null>(null);
    const [catNames, setCatNames] = useState<Record<string, string>>({});
    const [catTaxIds, setCatTaxIds] = useState<number[]>([]);
    const [savingCat, setSavingCat] = useState(false);

    const applyFilters = (next: { tab?: 'addons' | 'categories'; search?: string; store_id?: string; page?: number }) => {
        router.get(
            '/admin/addon',
            {
                tab: next.tab ?? tab,
                search: (next.search ?? search) || undefined,
                store_id: (next.store_id ?? storeFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetAddonForm = () => {
        setEditingAddonId(null);
        setAddonNames({});
        setAddonPrice('1.50');
        setAddonStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setAddonCatId(categoryRows[0]?.id ? String(categoryRows[0].id) : '');
        setAddonTaxIds([]);
    };

    const startEditAddon = (a: AddonRow) => {
        setEditingAddonId(a.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = a.name;
            } else {
                map[loc.code] = a.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
            }
        });
        setAddonNames(map);
        setAddonPrice(String(a.price ?? 0));
        setAddonStoreId(String(a.store_id));
        setAddonCatId(a.addon_category_id ? String(a.addon_category_id) : '');
        setAddonTaxIds((a.tax_vats ?? []).map((tv) => tv.tax_id));
    };

    const submitAddon = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (addonNames[primaryCode] ?? '').trim();
        if (!defaultName || !addonStoreId) {
            toast.error('Required fields missing', 'Select a store and enter an addon name.');
            return;
        }

        const payload = {
            name: defaultName,
            lang: locales.map((l) => l.code),
            name_translations: locales.map((l) => addonNames[l.code] ?? (l.code === primaryCode ? defaultName : '')),
            store_id: Number(addonStoreId),
            addon_category_id: addonCatId ? Number(addonCatId) : null,
            price: Number(addonPrice || 0),
            tax_ids: addonTaxIds,
        };

        setSavingAddon(true);
        try {
            if (editingAddonId) {
                await axios.post(`/admin/addon/update/${editingAddonId}`, payload);
                toast.success('Addon updated');
            } else {
                await axios.post('/admin/addon/store', payload);
                toast.success('Addon created');
            }
            resetAddonForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save addon.'));
        } finally {
            setSavingAddon(false);
        }
    };

    const resetCatForm = () => {
        setEditingCatId(null);
        setCatNames({});
        setCatTaxIds([]);
    };

    const startEditCat = (c: AddonCategoryRow) => {
        setEditingCatId(c.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = c.name;
            } else {
                map[loc.code] = c.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
            }
        });
        setCatNames(map);
        setCatTaxIds((c.tax_vats ?? []).map((tv) => tv.tax_id));
    };

    const submitCat = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (catNames[primaryCode] ?? '').trim();
        if (!defaultName) {
            toast.error('Category name required', 'Enter an addon category name.');
            return;
        }

        const payload = {
            name: defaultName,
            lang: locales.map((l) => l.code),
            name_translations: locales.map((l) => catNames[l.code] ?? (l.code === primaryCode ? defaultName : '')),
            tax_ids: catTaxIds,
            status: 1,
        };

        setSavingCat(true);
        try {
            if (editingCatId) {
                await axios.put(`/admin/addon/category/update/${editingCatId}`, payload);
                toast.success('Addon category updated');
            } else {
                await axios.post('/admin/addon/category/store', payload);
                toast.success('Addon category created');
            }
            resetCatForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save addon category.'));
        } finally {
            setSavingCat(false);
        }
    };

    const addonColumns: ColumnDef<AddonRow>[] = [
        {
            id: 'name',
            header: 'Addon Name',
            accessor: (a) => (
                <div>
                    <p className="font-semibold text-slate-900">{a.name}</p>
                    {(a.addon_category_name ?? a.addon_category?.name) && (
                        <p className="text-xs text-slate-500">Group: {a.addon_category_name ?? a.addon_category?.name}</p>
                    )}
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Restaurant / Store',
            accessor: (a) => <span className="text-xs text-slate-700">{a.store_name ?? a.store?.name ?? `Store #${a.store_id}`}</span>,
        },
        {
            id: 'price',
            header: 'Price',
            align: 'right',
            accessor: (a) => <span className="tabular-nums font-semibold text-slate-900">{formatCurrency(a.price)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (a) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(a.status)}
                        label={`Toggle status for ${a.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/addon/status/${a.id}`, { status: next ? 1 : 0 });
                                toast.success('Addon status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update addon status.'));
                            }
                        }}
                    />
                    <StatusBadge status={a.status ? 'online' : 'offline'} label={a.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (a) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEditAddon(a)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteAddonId(a.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const categoryColumns: ColumnDef<AddonCategoryRow>[] = [
        { id: 'id', header: 'ID', width: '80px', accessor: (c) => <span className="font-mono text-xs text-slate-500">#{c.id}</span> },
        { id: 'name', header: 'Addon Category Name', accessor: (c) => <span className="font-semibold text-slate-900">{c.name}</span> },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(c.status)}
                        label={`Toggle status for ${c.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/addon/addon-status/${c.id}`, { status: next ? 1 : 0 });
                                toast.success('Addon category status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update status.'));
                            }
                        }}
                    />
                    <StatusBadge status={c.status ? 'online' : 'offline'} label={c.status ? 'Active' : 'Inactive'} />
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
                        onClick={() => startEditCat(c)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteCatId(c.id)}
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
            {/* Dual Tab Header */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            setTab('addons');
                            applyFilters({ tab: 'addons', page: 1 });
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            tab === 'addons'
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        <UtensilsCrossed className="h-3.5 w-3.5" />
                        Food Addons
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            setTab('categories');
                            applyFilters({ tab: 'categories', page: 1 });
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            tab === 'categories'
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        <FolderPlus className="h-3.5 w-3.5" />
                        Addon Categories
                    </button>
                </div>

                <a
                    href="/admin/addon/export/xlsx"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <Download className="h-3.5 w-3.5" />
                    Export Addons
                </a>
            </div>

            {tab === 'addons' ? (
                <>
                    <form onSubmit={submitAddon} className="space-y-4">
                        <FormSection
                            title={editingAddonId ? `Edit Food Addon #${editingAddonId}` : 'Add Food Addon'}
                            description="Extra toppings, sides, or drinks attachable to food items."
                            columns={3}
                        >
                            <div className="md:col-span-3">
                                <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                                    {(locale) => (
                                        <FormField
                                            name={`addon_name_${locale.code}`}
                                            label={`Addon Name (${locale.label})`}
                                            required={locale.code === locales[0]?.code}
                                        >
                                            <input
                                                id={`addon_name_${locale.code}`}
                                                type="text"
                                                value={addonNames[locale.code] ?? ''}
                                                onChange={(e) => setAddonNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                                placeholder="e.g. Extra Egg, Teh Tarik, Chili Crab Sauce"
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                            />
                                        </FormField>
                                    )}
                                </MultiLangTabs>
                            </div>

                            <FormField name="addon_store" label="Restaurant / Store" required>
                                <select
                                    id="addon_store"
                                    value={addonStoreId}
                                    onChange={(e) => setAddonStoreId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    <option value="">Select store...</option>
                                    {stores.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="addon_cat" label="Addon Category">
                                <select
                                    id="addon_cat"
                                    value={addonCatId}
                                    onChange={(e) => setAddonCatId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    <option value="">Uncategorized</option>
                                    {categoryRows.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="addon_price" label="Price (SGD)" required>
                                <input
                                    id="addon_price"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={addonPrice}
                                    onChange={(e) => setAddonPrice(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            {productWiseTax && taxVats.length > 0 && (
                                <FormField name="addon_tax" label="Product-Wise Tax / GST" className="md:col-span-3">
                                    <select
                                        id="addon_tax"
                                        multiple
                                        value={addonTaxIds.map(String)}
                                        onChange={(e) =>
                                            setAddonTaxIds(Array.from(e.target.selectedOptions, (o) => Number(o.value)))
                                        }
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[72px]"
                                    >
                                        {taxVats.map((tv) => (
                                            <option key={tv.id} value={tv.id}>
                                                {tv.name} ({tv.tax_rate}%)
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            )}

                            <div className="md:col-span-3 flex items-center justify-end gap-2 pt-2">
                                {editingAddonId && (
                                    <button
                                        type="button"
                                        onClick={resetAddonForm}
                                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        Cancel Edit
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={savingAddon}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    {savingAddon ? 'Saving...' : editingAddonId ? 'Update Addon' : 'Add Addon'}
                                </button>
                            </div>
                        </FormSection>
                    </form>

                    <DataTable
                        columns={addonColumns}
                        data={addonRows}
                        search={{
                            value: search,
                            placeholder: 'Search addons...',
                            onChange: (val) => {
                                setSearch(val);
                                applyFilters({ search: val, page: 1 });
                            },
                        }}
                        toolbarSlot={
                            <select
                                value={storeFilter}
                                onChange={(e) => {
                                    setStoreFilter(e.target.value);
                                    applyFilters({ store_id: e.target.value, page: 1 });
                                }}
                                aria-label="Filter addons by store"
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                            >
                                <option value="">All Restaurants</option>
                                {stores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        }
                        pagination={
                            addonPagination
                                ? {
                                      currentPage: addonPagination.current_page,
                                      perPage: addonPagination.per_page,
                                      total: addonPagination.total,
                                      lastPage: addonPagination.last_page,
                                      onPageChange: (p) => applyFilters({ page: p }),
                                  }
                                : undefined
                        }
                        emptyState={{
                            icon: <UtensilsCrossed className="h-8 w-8" />,
                            title: 'No addons found',
                            description: 'Create food addons above.',
                        }}
                    />
                </>
            ) : (
                <>
                    <form onSubmit={submitCat} className="space-y-4">
                        <FormSection
                            title={editingCatId ? `Edit Addon Category #${editingCatId}` : 'Add Addon Category'}
                            description="Group food addons logically (e.g. Beverages, Sides, Sauces)."
                            columns={2}
                        >
                            <div className="md:col-span-2">
                                <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                                    {(locale) => (
                                        <FormField
                                            name={`cat_name_${locale.code}`}
                                            label={`Category Name (${locale.label})`}
                                            required={locale.code === locales[0]?.code}
                                        >
                                            <input
                                                id={`cat_name_${locale.code}`}
                                                type="text"
                                                value={catNames[locale.code] ?? ''}
                                                onChange={(e) => setCatNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                                placeholder="e.g. Sides, Drinks, Toppings"
                                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                            />
                                        </FormField>
                                    )}
                                </MultiLangTabs>
                            </div>

                            {categoryWiseTax && taxVats.length > 0 && (
                                <FormField name="cat_tax" label="Category-Wise Tax / GST" className="md:col-span-2">
                                    <select
                                        id="cat_tax"
                                        multiple
                                        value={catTaxIds.map(String)}
                                        onChange={(e) =>
                                            setCatTaxIds(Array.from(e.target.selectedOptions, (o) => Number(o.value)))
                                        }
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[72px]"
                                    >
                                        {taxVats.map((tv) => (
                                            <option key={tv.id} value={tv.id}>
                                                {tv.name} ({tv.tax_rate}%)
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            )}

                            <div className="md:col-span-2 flex items-center justify-end gap-2 pt-2">
                                {editingCatId && (
                                    <button
                                        type="button"
                                        onClick={resetCatForm}
                                        className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                                    >
                                        Cancel Edit
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    disabled={savingCat}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    <Plus className="h-3.5 w-3.5" />
                                    {savingCat ? 'Saving...' : editingCatId ? 'Update Category' : 'Add Category'}
                                </button>
                            </div>
                        </FormSection>
                    </form>

                    <DataTable
                        columns={categoryColumns}
                        data={categoryRows}
                        search={{
                            value: search,
                            placeholder: 'Search addon categories...',
                            onChange: (val) => {
                                setSearch(val);
                                applyFilters({ search: val, page: 1 });
                            },
                        }}
                        pagination={
                            categoryPagination
                                ? {
                                      currentPage: categoryPagination.current_page,
                                      perPage: categoryPagination.per_page,
                                      total: categoryPagination.total,
                                      lastPage: categoryPagination.last_page,
                                      onPageChange: (p) => applyFilters({ page: p }),
                                  }
                                : undefined
                        }
                        emptyState={{
                            icon: <FolderPlus className="h-8 w-8" />,
                            title: 'No addon categories found',
                            description: 'Create an addon category above.',
                        }}
                    />
                </>
            )}

            <ConfirmModal
                open={deleteAddonId !== null}
                onOpenChange={(o) => !o && setDeleteAddonId(null)}
                title="Delete Food Addon"
                description="Remove this addon? Menu items using it will no longer offer it."
                confirmLabel="Delete Addon"
                onConfirm={async () => {
                    if (!deleteAddonId) return;
                    try {
                        await axios.delete(`/admin/addon/delete/${deleteAddonId}`);
                        toast.success('Addon deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete addon.'));
                    }
                }}
            />

            <ConfirmModal
                open={deleteCatId !== null}
                onOpenChange={(o) => !o && setDeleteCatId(null)}
                title="Delete Addon Category"
                description="Remove this addon category?"
                confirmLabel="Delete Category"
                onConfirm={async () => {
                    if (!deleteCatId) return;
                    try {
                        await axios.delete(`/admin/addon/category/delete/${deleteCatId}`);
                        toast.success('Addon category deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete addon category.'));
                    }
                }}
            />
        </div>
    );
}

export default function Addons(props: AddonsProps) {
    return (
        <AdminShell
            title="Food Addons & Categories"
            subtitle="Manage restaurant add-ons, toppings, and addon groups."
        >
            <Head title="Addons" />
            <AddonsContent {...props} />
        </AdminShell>
    );
}
