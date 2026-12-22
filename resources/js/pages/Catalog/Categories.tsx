import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Download,
    FileSpreadsheet,
    FolderTree,
    Pencil,
    Plus,
    Star,
    Trash2,
    Upload,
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
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface CategoryRow {
    id: number;
    name: string;
    parent_id: number;
    position: number;
    priority: number;
    status: boolean;
    featured: boolean;
    image?: string | null;
    image_full_url?: string | null;
    products_count?: number;
    childes_count?: number;
    parent?: { id: number; name: string } | null;
    tax_vats?: Array<{ tax_id: number; tax?: { id: number; name: string; tax_rate: number } }>;
    translations?: TranslationEntry[];
}

interface CategoriesProps {
    categories: Paginated<CategoryRow> | CategoryRow[];
    mainCategories?: CategoryRow[];
    parentCategories?: CategoryRow[];
    taxVats?: Array<{ id: number; name: string; tax_rate: number }>;
    categoryWiseTax?: boolean;
    position?: number;
    filters?: {
        search?: string;
        status?: string;
        position?: number | string | null;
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

function CategoriesContent({
    categories,
    mainCategories: rawMainCategories,
    parentCategories,
    taxVats = [],
    categoryWiseTax = false,
    position: initialPosition,
    filters,
}: CategoriesProps) {
    const mainCategories = rawMainCategories ?? parentCategories ?? [];
    const toast = useToast();
    const { languages, activeModule } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(categories);
    const pagination = !Array.isArray(categories) ? categories : null;

    const currentPosition = Number(filters?.position ?? initialPosition ?? 0);
    const isSubCategory = currentPosition === 1;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters?.status ?? 'all');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [names, setNames] = useState<Record<string, string>>({});
    const [parentId, setParentId] = useState<string>(mainCategories[0]?.id ? String(mainCategories[0].id) : '');
    const [priority, setPriority] = useState('0');
    const [selectedTaxIds, setSelectedTaxIds] = useState<number[]>([]);
    const [imageFile, setImageFile] = useState<File | null>(null);

    const [bulkModalOpen, setBulkModalOpen] = useState(false);
    const [bulkFile, setBulkFile] = useState<File | null>(null);
    const [bulkMode, setBulkMode] = useState<'import' | 'update'>('import');
    const [bulkBusy, setBulkBusy] = useState(false);

    const applyFilters = (next: { search?: string; status?: string; position?: number; page?: number }) => {
        router.get(
            '/admin/category/add',
            {
                position: next.position ?? currentPosition,
                search: (next.search ?? search) || undefined,
                status: (next.status ?? statusFilter) !== 'all' ? next.status ?? statusFilter : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
        setParentId(mainCategories[0]?.id ? String(mainCategories[0].id) : '');
        setPriority('0');
        setSelectedTaxIds([]);
        setImageFile(null);
    };

    const startEdit = (row: CategoryRow) => {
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
        setParentId(row.parent_id ? String(row.parent_id) : '');
        setPriority(String(row.priority ?? 0));
        setSelectedTaxIds((row.tax_vats ?? []).map((tv) => tv.tax_id));
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (names[primaryCode] ?? '').trim();
        if (!defaultName) {
            toast.error('Category name required', 'Enter the category name in the primary language tab.');
            return;
        }
        if (isSubCategory && !parentId) {
            toast.error('Parent category required', 'Select a parent Level 1 category.');
            return;
        }

        const fd = new FormData();
        fd.append('name', defaultName);
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('name_translations[]', names[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
        });
        fd.append('position', String(currentPosition));
        fd.append('parent_id', isSubCategory ? parentId : '0');
        fd.append('priority', priority || '0');
        if (imageFile) fd.append('image', imageFile);
        selectedTaxIds.forEach((id) => fd.append('tax_ids[]', String(id)));

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/category/update/${editingId}`, fd);
                toast.success('Category updated', `${defaultName} saved.`);
            } else {
                await axios.post('/admin/category/store', fd);
                toast.success('Category created', `${defaultName} added.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save category.'));
        } finally {
            setSaving(false);
        }
    };

    const updatePriority = async (cat: CategoryRow, nextPriority: number) => {
        try {
            await axios.post(`/admin/category/priority/${cat.id}`, { priority: nextPriority });
            toast.success('Priority updated', `${cat.name} priority set to ${nextPriority}.`);
            router.reload();
        } catch (err) {
            toast.error('Priority update failed', extractAxiosError(err, 'Unable to update priority.'));
        }
    };

    const handleBulkSubmit = async (e: FormEvent) => {
        e.preventDefault();
        if (!bulkFile) {
            toast.warning('Select file', 'Choose a CSV or XLSX file first.');
            return;
        }
        const fd = new FormData();
        fd.append('file', bulkFile);
        fd.append('button', bulkMode);

        setBulkBusy(true);
        try {
            await axios.post('/admin/category/bulk-import', fd);
            toast.success('Bulk upload completed', 'Categories processed successfully.');
            setBulkFile(null);
            setBulkModalOpen(false);
            router.reload();
        } catch (err) {
            toast.error('Bulk import failed', extractAxiosError(err, 'Invalid CSV/XLSX payload.'));
        } finally {
            setBulkBusy(false);
        }
    };

    const columns: ColumnDef<CategoryRow>[] = [
        {
            id: 'name',
            header: isSubCategory ? 'Sub-Category (Level 2)' : 'Category (Level 1)',
            accessor: (c) => (
                <div className="flex items-center gap-3">
                    {!isSubCategory &&
                        (c.image_full_url ? (
                            <img
                                src={c.image_full_url}
                                alt={c.name}
                                className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                            />
                        ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                                <FolderTree className="h-4 w-4" />
                            </div>
                        ))}
                    <div>
                        <p className="font-semibold text-slate-900">{c.name}</p>
                        <p className="text-xs text-slate-500">
                            ID #{c.id}
                            {isSubCategory && c.parent ? ` · Parent: ${c.parent.name}` : ''}
                            {!isSubCategory && typeof c.childes_count === 'number' ? ` · ${c.childes_count} sub-categories` : ''}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'priority',
            header: 'Priority',
            align: 'center',
            accessor: (c) => (
                <select
                    value={c.priority ?? 0}
                    aria-label={`Priority for ${c.name}`}
                    onChange={(e) => void updatePriority(c, Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium tabular-nums"
                >
                    {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                            {n === 0 ? 'Normal (0)' : n === 10 ? 'High (10)' : n}
                        </option>
                    ))}
                </select>
            ),
        },
        ...(!isSubCategory
            ? [
                  {
                      id: 'featured',
                      header: 'Featured',
                      align: 'center' as const,
                      accessor: (c: CategoryRow) => (
                          <div className="inline-flex items-center gap-1.5">
                              <StatusToggle
                                  checked={Boolean(c.featured)}
                                  label={`Toggle featured for ${c.name}`}
                                  onToggle={async (next) => {
                                      try {
                                          await axios.post(`/admin/category/featured/${c.id}`, { featured: next ? 1 : 0 });
                                          toast.success('Featured updated', `${c.name} updated.`);
                                          router.reload();
                                      } catch (err) {
                                          throw new Error(extractAxiosError(err, 'Unable to update featured flag.'));
                                      }
                                  }}
                              />
                              {c.featured && <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />}
                          </div>
                      ),
                  },
              ]
            : []),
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
                                await axios.post(`/admin/category/status/${c.id}`, { status: next ? 1 : 0 });
                                toast.success('Status updated', `${c.name} is now ${next ? 'Active' : 'Inactive'}.`);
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
                        title="Edit category"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(c.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete category"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Level Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => {
                            resetForm();
                            applyFilters({ position: 0, page: 1 });
                        }}
                        className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            !isSubCategory
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        Level 1 — Main Categories
                    </button>
                    <button
                        type="button"
                        onClick={() => {
                            resetForm();
                            applyFilters({ position: 1, page: 1 });
                        }}
                        className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            isSubCategory
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        Level 2 — Sub-Categories
                    </button>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setBulkModalOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Bulk CSV / XLSX Upload
                    </button>
                    <a
                        href="/admin/category/export/xlsx"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                    <a
                        href="/admin/category/export/csv"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        CSV
                    </a>
                </div>
            </div>

            {/* Bulk Upload Panel */}
            {bulkModalOpen && (
                <form onSubmit={handleBulkSubmit} className="rounded-xl border border-teal-200 bg-teal-50/40 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <FileSpreadsheet className="h-4 w-4 text-teal-700" />
                            <h3 className="text-sm font-semibold text-slate-900">Bulk Category CSV / XLSX Upload</h3>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="radio"
                                    name="bulkMode"
                                    checked={bulkMode === 'import'}
                                    onChange={() => setBulkMode('import')}
                                />
                                Import New
                            </label>
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                <input
                                    type="radio"
                                    name="bulkMode"
                                    checked={bulkMode === 'update'}
                                    onChange={() => setBulkMode('update')}
                                />
                                Bulk Update Existing
                            </label>
                        </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <input
                            type="file"
                            accept=".csv,.xlsx,.xls"
                            onChange={(e) => setBulkFile(e.target.files?.[0] ?? null)}
                            className="text-xs text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-700 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
                        />
                        <button
                            type="submit"
                            disabled={bulkBusy}
                            className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            {bulkBusy ? 'Uploading...' : 'Upload Spreadsheet'}
                        </button>
                        <a
                            href="/admin/category/bulk-export"
                            className="text-xs font-medium text-teal-700 hover:underline"
                        >
                            Download Template / Export
                        </a>
                    </div>
                </form>
            )}

            {/* Create / Edit Form */}
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={
                        editingId
                            ? `Edit ${isSubCategory ? 'Sub-Category' : 'Category'} #${editingId}`
                            : `Add ${isSubCategory ? 'Sub-Category (Level 2)' : 'Main Category (Level 1)'}`
                    }
                    description={`Module: ${activeModule?.module_name ?? 'Current Module'}`}
                    columns={3}
                >
                    <div className="md:col-span-3">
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
                                        value={names[locale.code] ?? ''}
                                        onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                        placeholder={isSubCategory ? 'e.g. Organic Vegetables' : 'e.g. Fresh Produce'}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    {isSubCategory && (
                        <FormField name="parent_id" label="Parent Main Category" required>
                            <select
                                id="parent_id"
                                value={parentId}
                                onChange={(e) => setParentId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                                <option value="">Select parent category...</option>
                                {mainCategories.map((mc) => (
                                    <option key={mc.id} value={mc.id}>
                                        {mc.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    )}

                    <FormField name="priority" label="Display Priority (0–10)">
                        <select
                            id="priority"
                            value={priority}
                            onChange={(e) => setPriority(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                                <option key={n} value={n}>
                                    {n === 0 ? 'Normal (0)' : n === 10 ? 'Highest (10)' : n}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    {!isSubCategory && (
                        <FormField name="image" label="Category Image (1:1)">
                            <input
                                id="image"
                                type="file"
                                accept="image/*"
                                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                            />
                        </FormField>
                    )}

                    {!isSubCategory && categoryWiseTax && taxVats.length > 0 && (
                        <FormField name="tax_ids" label="Category-Wise Tax / GST">
                            <select
                                id="tax_ids"
                                multiple
                                value={selectedTaxIds.map(String)}
                                onChange={(e) =>
                                    setSelectedTaxIds(Array.from(e.target.selectedOptions, (opt) => Number(opt.value)))
                                }
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[76px]"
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
                            {saving ? 'Saving...' : editingId ? 'Update Category' : 'Add Category'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search categories...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            applyFilters({ status: e.target.value, page: 1 });
                        }}
                        aria-label="Filter by status"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="all">All Status</option>
                        <option value="active">Active Only</option>
                        <option value="inactive">Inactive Only</option>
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
                    icon: <FolderTree className="h-8 w-8" />,
                    title: 'No categories found',
                    description: 'Create a category above or import via CSV/XLSX.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Category"
                description="Remove this category? Items assigned to it may lose their category link."
                confirmLabel="Delete Category"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/category/delete/${deleteId}`);
                        toast.success('Category deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete category.'));
                    }
                }}
            />
        </div>
    );
}

export default function Categories(props: CategoriesProps) {
    return (
        <AdminShell
            title="Categories & Sub-Categories"
            subtitle="Manage 2-level catalog hierarchy, display priority, featured flags, and bulk CSV/XLSX imports."
        >
            <Head title="Categories" />
            <CategoriesContent {...props} />
        </AdminShell>
    );
}
