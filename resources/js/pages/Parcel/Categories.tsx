import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface ParcelCategoryRow {
    id: number;
    name: string;
    description?: string | null;
    image?: string | null;
    image_full_url?: string | null;
    charge?: number | null;
    status: boolean;
    orders_count?: number;
    translations?: Array<{ locale: string; key: string; value: string }>;
}

interface ParcelCategoriesProps {
    parcelCategories?: Paginated<ParcelCategoryRow> | ParcelCategoryRow[];
    parcel_categories?: Paginated<ParcelCategoryRow> | ParcelCategoryRow[];
    categories?: Paginated<ParcelCategoryRow> | ParcelCategoryRow[];
    filters?: {
        search?: string;
        status?: string;
    };
}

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

function ParcelCategoriesContent({
    parcelCategories,
    parcel_categories,
    categories,
    filters,
}: ParcelCategoriesProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const source = parcelCategories ?? parcel_categories ?? categories;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters?.status ?? 'all');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');

    const [editingId, setEditingId] = useState<number | null>(null);
    const [names, setNames] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [charge, setCharge] = useState('0');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [saving, setSaving] = useState(false);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const applyFilter = (next: { search?: string; status?: string; page?: number }) => {
        router.get(
            '/admin/parcel/category',
            {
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
        setDescriptions({});
        setCharge('0');
        setImageFile(null);
    };

    const startEdit = (row: ParcelCategoryRow) => {
        setEditingId(row.id);
        setCharge(String(row.charge ?? 0));
        setImageFile(null);
        const nameMap: Record<string, string> = {};
        const descMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                nameMap[loc.code] = row.name;
                descMap[loc.code] = row.description ?? '';
            } else {
                nameMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
                descMap[loc.code] =
                    row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setNames(nameMap);
        setDescriptions(descMap);
    };

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        const primary = locales[0]?.code ?? 'default';
        const defaultName = (names[primary] ?? '').trim();
        const defaultDesc = (descriptions[primary] ?? '').trim();

        if (!defaultName || !defaultDesc) {
            toast.error('Required fields missing', 'Enter both default category name and description.');
            return;
        }
        if (!editingId && !imageFile) {
            toast.error('Image required', 'Upload a category icon/image.');
            return;
        }

        const fd = new FormData();
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('name[]', names[loc.code] ?? (loc.code === primary ? defaultName : ''));
            fd.append('description[]', descriptions[loc.code] ?? (loc.code === primary ? defaultDesc : ''));
        });
        fd.append('charge', charge || '0');
        if (imageFile) {
            fd.append('image', imageFile);
        }

        setSaving(true);
        try {
            if (editingId) {
                fd.append('_method', 'PUT');
                await axios.post(`/admin/parcel/category/${editingId}`, fd, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                toast.success('Parcel category updated');
            } else {
                await axios.post('/admin/parcel/category', fd, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                toast.success('Parcel category created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save parcel category.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<ParcelCategoryRow>[] = [
        {
            id: 'category',
            header: 'Category',
            accessor: (c) => (
                <div className="flex items-center gap-3">
                    {c.image_full_url ? (
                        <img
                            src={c.image_full_url}
                            alt={c.name}
                            className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0"
                        />
                    ) : (
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                            <Package className="h-4 w-4" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{c.name}</p>
                        {c.description && <p className="text-xs text-slate-500 line-clamp-1">{c.description}</p>}
                    </div>
                </div>
            ),
        },
        {
            id: 'charge',
            header: 'Additional Charge',
            align: 'right',
            accessor: (c) => (
                <span className="font-semibold tabular-nums text-slate-800">{formatCurrency(c.charge ?? 0)}</span>
            ),
        },
        {
            id: 'orders',
            header: 'Orders',
            align: 'center',
            accessor: (c) => <span className="tabular-nums text-xs text-slate-600">{c.orders_count ?? 0}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <StatusToggle
                    checked={Boolean(c.status)}
                    label={`Toggle status for ${c.name}`}
                    onToggle={async (next) => {
                        await axios.get(`/admin/parcel/category/status/${c.id}/${next ? 1 : 0}`);
                        toast.success('Category status updated');
                        router.reload();
                    }}
                />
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <form onSubmit={handleSubmit} className="lg:col-span-5">
                <FormSection
                    title={editingId ? 'Edit Parcel Category' : 'Add Parcel Category'}
                    description="Define parcel item types and optional category surcharge."
                    columns={1}
                >
                    <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                        {(loc) => (
                            <div className="space-y-3">
                                <FormField
                                    name={`pc-name-${loc.code}`}
                                    label={`Name (${loc.label})`}
                                    required={loc.code === locales[0]?.code}
                                >
                                    <input
                                        id={`pc-name-${loc.code}`}
                                        value={names[loc.code] ?? ''}
                                        onChange={(e) => setNames({ ...names, [loc.code]: e.target.value })}
                                        placeholder="e.g. Fragile Documents / Electronics"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                                <FormField
                                    name={`pc-desc-${loc.code}`}
                                    label={`Description (${loc.label})`}
                                    required={loc.code === locales[0]?.code}
                                >
                                    <textarea
                                        id={`pc-desc-${loc.code}`}
                                        rows={2}
                                        value={descriptions[loc.code] ?? ''}
                                        onChange={(e) => setDescriptions({ ...descriptions, [loc.code]: e.target.value })}
                                        placeholder="Handling guidelines and category scope"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            </div>
                        )}
                    </MultiLangTabs>

                    <FormField name="charge" label="Additional Category Charge (S$)" hint="Added on top of the zone delivery rule.">
                        <input
                            id="charge"
                            type="number"
                            step="0.01"
                            min={0}
                            value={charge}
                            onChange={(e) => setCharge(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="image" label="Category Icon / Image" required={!editingId}>
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                        />
                    </FormField>

                    <div className="flex items-center justify-end gap-2">
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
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

            <div className="lg:col-span-7">
                <DataTable
                    columns={columns}
                    data={rows}
                    search={{
                        value: search,
                        placeholder: 'Search parcel categories...',
                        onChange: (val) => {
                            setSearch(val);
                            applyFilter({ search: val, page: 1 });
                        },
                    }}
                    toolbarSlot={
                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                applyFilter({ status: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                        >
                            <option value="all">All Status</option>
                            <option value="active">Active</option>
                            <option value="inactive">Inactive</option>
                        </select>
                    }
                    pagination={
                        pagination
                            ? {
                                  currentPage: pagination.current_page,
                                  perPage: pagination.per_page,
                                  total: pagination.total,
                                  lastPage: pagination.last_page,
                                  onPageChange: (page) => applyFilter({ page }),
                              }
                            : undefined
                    }
                    emptyState={{
                        icon: <Package className="h-8 w-8" />,
                        title: 'No parcel categories found',
                        description: 'Create categories like Documents, Parcels, or Fragile on the left.',
                    }}
                />
            </div>

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Parcel Category"
                description="Delete this parcel category? Existing parcel orders retain their historical reference."
                confirmLabel="Delete"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/parcel/category/${deleteId}`);
                        toast.success('Parcel category deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete category.'));
                    }
                }}
            />
        </div>
    );
}

export default function Categories(props: ParcelCategoriesProps) {
    return (
        <AdminShell
            title="Parcel Categories"
            subtitle="Configure courier parcel categories, icons, and additive pricing surcharges."
        >
            <Head title="Parcel Categories" />
            <ParcelCategoriesContent {...props} />
        </AdminShell>
    );
}
