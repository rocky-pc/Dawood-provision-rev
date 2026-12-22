import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Award, Pencil, Plus, Trash2 } from 'lucide-react';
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

interface BrandRow {
    id: number;
    name: string;
    image?: string | null;
    image_full_url?: string | null;
    status: boolean;
    items_count?: number;
    translations?: TranslationEntry[];
}

interface BrandsProps {
    brands: Paginated<BrandRow> | BrandRow[];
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

function BrandsContent({ brands, filters }: BrandsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(brands);
    const pagination = !Array.isArray(brands) ? brands : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [names, setNames] = useState<Record<string, string>>({});
    const [imageFile, setImageFile] = useState<File | null>(null);

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/brand', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
        setImageFile(null);
    };

    const startEdit = (row: BrandRow) => {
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
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (names[primaryCode] ?? '').trim();
        if (!defaultName) {
            toast.error('Brand name required', 'Enter a brand name.');
            return;
        }

        const fd = new FormData();
        fd.append('name', defaultName);
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('name_translations[]', names[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
        });
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/brand/update/${editingId}`, fd);
                toast.success('Brand updated');
            } else {
                await axios.post('/admin/brand/store', fd);
                toast.success('Brand created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save brand.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<BrandRow>[] = [
        {
            id: 'brand',
            header: 'Brand',
            accessor: (b) => (
                <div className="flex items-center gap-3">
                    {b.image_full_url ? (
                        <img
                            src={b.image_full_url}
                            alt={b.name}
                            className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                        />
                    ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                            <Award className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{b.name}</p>
                        <p className="text-xs text-slate-500">ID #{b.id}</p>
                    </div>
                </div>
            ),
        },
        {
            id: 'items',
            header: 'Products',
            align: 'center',
            accessor: (b) => <span className="tabular-nums text-xs text-slate-700">{b.items_count ?? 0}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (b) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(b.status)}
                        label={`Toggle status for ${b.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/brand/status/${b.id}`, { status: next ? 1 : 0 });
                                toast.success('Brand status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update brand status.'));
                            }
                        }}
                    />
                    <StatusBadge status={b.status ? 'online' : 'offline'} label={b.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (b) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(b)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(b.id)}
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
                    title={editingId ? `Edit Brand #${editingId}` : 'Add Brand'}
                    description="Brands are available in Grocery and E-Commerce product catalogs."
                    columns={2}
                >
                    <div className="md:col-span-2">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(locale) => (
                                <FormField
                                    name={`brand_name_${locale.code}`}
                                    label={`Brand Name (${locale.label})`}
                                    required={locale.code === locales[0]?.code}
                                >
                                    <input
                                        id={`brand_name_${locale.code}`}
                                        type="text"
                                        value={names[locale.code] ?? ''}
                                        onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                        placeholder="e.g. Yeo's, Pokka, Nestle"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="brand_image" label="Brand Logo (1:1)">
                        <input
                            id="brand_image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                        />
                    </FormField>

                    <div className="flex items-end justify-end gap-2">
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
                            {saving ? 'Saving...' : editingId ? 'Update Brand' : 'Add Brand'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search brands...',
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
                    icon: <Award className="h-8 w-8" />,
                    title: 'No brands found',
                    description: 'Create a brand above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Brand"
                description="Delete this brand from the catalog?"
                confirmLabel="Delete Brand"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/brand/delete/${deleteId}`);
                        toast.success('Brand deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete brand.'));
                    }
                }}
            />
        </div>
    );
}

export default function Brands(props: BrandsProps) {
    return (
        <AdminShell title="Brands" subtitle="Manage product brands for Grocery and E-Commerce storefronts.">
            <Head title="Brands" />
            <BrandsContent {...props} />
        </AdminShell>
    );
}
