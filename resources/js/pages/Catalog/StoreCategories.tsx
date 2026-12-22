import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, FolderKanban, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface StoreCategoryRow {
    id: number;
    name: string;
    store_id: number;
    priority: number;
    status: boolean | number;
    image?: string | null;
    image_full_url?: string | null;
    store_name?: string | null;
    store?: { id: number; name: string; zone?: { id: number; name: string } | null } | null;
    translations?: TranslationEntry[];
}

interface StoreCategoriesProps {
    categories?: Paginated<StoreCategoryRow> | StoreCategoryRow[];
    storeCategories?: Paginated<StoreCategoryRow> | StoreCategoryRow[];
    stores?: Array<{ id: number; name: string }>;
    featureEnabled?: boolean;
    filters?: {
        search?: string;
        store_id?: string | number | null;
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

function StoreCategoriesContent({
    categories: rawCategories,
    storeCategories,
    stores = [],
    featureEnabled = true,
    filters,
}: StoreCategoriesProps) {
    const categories = storeCategories ?? rawCategories ?? [];
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(categories);
    const pagination = !Array.isArray(categories) ? categories : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [names, setNames] = useState<Record<string, string>>({});
    const [storeId, setStoreId] = useState(stores[0]?.id ? String(stores[0].id) : '');
    const [priority, setPriority] = useState('0');
    const [imageFile, setImageFile] = useState<File | null>(null);

    const applyFilters = (next: { search?: string; store_id?: string; page?: number }) => {
        router.get(
            '/admin/store-category',
            {
                search: (next.search ?? search) || undefined,
                store_id: (next.store_id ?? storeFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setPriority('0');
        setImageFile(null);
    };

    const startEdit = (row: StoreCategoryRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.name;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
            }
        });
        setNames(map);
        setStoreId(String(row.store_id));
        setPriority(String(row.priority ?? 0));
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (names[primaryCode] ?? '').trim();
        if (!defaultName || !storeId) {
            toast.error('Required fields missing', 'Select a store and enter a store category name.');
            return;
        }

        const fd = new FormData();
        fd.append('name', defaultName);
        fd.append('store_id', storeId);
        fd.append('priority', priority || '0');
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('name_translations[]', names[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
        });
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/store-category/update/${editingId}`, fd);
                toast.success('Store category updated');
            } else {
                await axios.post('/admin/store-category/store', fd);
                toast.success('Store category created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save store category.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<StoreCategoryRow>[] = [
        {
            id: 'name',
            header: 'Store Category',
            accessor: (c) => (
                <div className="flex items-center gap-3">
                    {c.image_full_url ? (
                        <img
                            src={c.image_full_url}
                            alt={c.name}
                            className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                        />
                    ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                            <FolderKanban className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">ID #{c.id}</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Store',
            accessor: (c) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{c.store_name ?? c.store?.name ?? `Store #${c.store_id}`}</p>
                    {c.store?.zone && <p className="text-slate-500">{c.store.zone.name}</p>}
                </div>
            ),
        },
        {
            id: 'priority',
            header: 'Priority',
            align: 'center',
            accessor: (c) => (
                <input
                    type="number"
                    min={0}
                    max={100}
                    defaultValue={c.priority ?? 0}
                    onBlur={async (e) => {
                        const val = Number(e.target.value || 0);
                        if (val === (c.priority ?? 0)) return;
                        try {
                            await axios.post(`/admin/store-category/priority/${c.id}`, { priority: val });
                            toast.success('Priority updated');
                            router.reload();
                        } catch (err) {
                            toast.error('Priority update failed', extractAxiosError(err, 'Unable to update priority.'));
                        }
                    }}
                    className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center text-xs tabular-nums"
                />
            ),
        },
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
                                await axios.post(`/admin/store-category/status/${c.id}`, { status: next ? 1 : 0 });
                                toast.success('Status updated');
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
            {!featureEnabled && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
                    Store Categories feature is currently disabled in Business Settings.
                </div>
            )}

            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? `Edit Store Category #${editingId}` : 'Add Store Category'}
                    description="Store-specific shelves/aisles used by merchants to organize products inside their storefront."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(locale) => (
                                <FormField
                                    name={`sc_name_${locale.code}`}
                                    label={`Store Category Name (${locale.label})`}
                                    required={locale.code === locales[0]?.code}
                                >
                                    <input
                                        id={`sc_name_${locale.code}`}
                                        type="text"
                                        value={names[locale.code] ?? ''}
                                        onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                        placeholder="e.g. Chef Specials, House Pantry"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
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
                            <option value="">Select store...</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="priority" label="Priority">
                        <input
                            id="priority"
                            type="number"
                            min={0}
                            value={priority}
                            onChange={(e) => setPriority(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="image" label="Image (Optional)">
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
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
                            {saving ? 'Saving...' : editingId ? 'Update Store Category' : 'Add Store Category'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search store categories...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <select
                            value={storeFilter}
                            onChange={(e) => {
                                setStoreFilter(e.target.value);
                                applyFilters({ store_id: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by store"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Stores</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/store-category/export?type=xlsx"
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
                    icon: <FolderKanban className="h-8 w-8" />,
                    title: 'No store categories found',
                    description: 'Add a store-level category above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Store Category"
                description="Delete this store category? Products inside will no longer reference this shelf."
                confirmLabel="Delete"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/store-category/delete/${deleteId}`);
                        toast.success('Store category deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete store category.'));
                    }
                }}
            />
        </div>
    );
}

export default function StoreCategories(props: StoreCategoriesProps) {
    return (
        <AdminShell
            title="Store Categories"
            subtitle="Manage per-store custom categories and shelf ordering."
        >
            <Head title="Store Categories" />
            <StoreCategoriesContent {...props} />
        </AdminShell>
    );
}
