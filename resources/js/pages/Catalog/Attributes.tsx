import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, Pencil, Plus, Sliders, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface AttributeRow {
    id: number;
    name: string;
    items_count?: number;
    translations?: TranslationEntry[];
}

interface AttributesProps {
    attributes: Paginated<AttributeRow> | AttributeRow[];
    usageStats?: Record<number, number>;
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

function AttributesContent({ attributes, usageStats = {}, filters }: AttributesProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(attributes);
    const pagination = !Array.isArray(attributes) ? attributes : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [names, setNames] = useState<Record<string, string>>({});

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/admin/attribute',
            { search: val || undefined, page },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
    };

    const startEdit = (row: AttributeRow) => {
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
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (names[primaryCode] ?? '').trim();
        if (!defaultName) {
            toast.error('Attribute name required', 'Enter an attribute name.');
            return;
        }

        const payload = {
            name: defaultName,
            lang: locales.map((l) => l.code),
            name_translations: locales.map((l) => names[l.code] ?? (l.code === primaryCode ? defaultName : '')),
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/attribute/update/${editingId}`, payload);
                toast.success('Attribute updated');
            } else {
                await axios.post('/admin/attribute/store', payload);
                toast.success('Attribute created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save attribute.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<AttributeRow>[] = [
        { id: 'id', header: 'ID', width: '80px', accessor: (a) => <span className="font-mono text-xs text-slate-500">#{a.id}</span> },
        { id: 'name', header: 'Attribute Name', accessor: (a) => <span className="font-semibold text-slate-900">{a.name}</span> },
        {
            id: 'usage',
            header: 'Items Using',
            align: 'center',
            accessor: (a) => (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-700">
                    {usageStats[a.id] ?? a.items_count ?? 0}
                </span>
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
                        onClick={() => startEdit(a)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(a.id)}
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
                    title={editingId ? `Edit Attribute #${editingId}` : 'Add Variation Attribute'}
                    description="Used to generate Cartesian product variant matrices (e.g. Size, Color, Pack Weight)."
                    columns={1}
                >
                    <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                        {(locale) => (
                            <FormField
                                name={`attr_name_${locale.code}`}
                                label={`Attribute Name (${locale.label})`}
                                required={locale.code === locales[0]?.code}
                            >
                                <input
                                    id={`attr_name_${locale.code}`}
                                    type="text"
                                    value={names[locale.code] ?? ''}
                                    onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                    placeholder="e.g. Size, Flavor, Weight"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                        )}
                    </MultiLangTabs>
                    <div className="flex items-center justify-end gap-2 pt-2">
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
                            {saving ? 'Saving...' : editingId ? 'Update Attribute' : 'Add Attribute'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search attributes...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <a
                            href="/admin/attribute/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <a
                            href="/admin/attribute/export/csv"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            CSV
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
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Sliders className="h-8 w-8" />,
                    title: 'No attributes defined',
                    description: 'Create attributes like Size, Pack, or Color above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Attribute"
                description="Delete this product attribute? Existing item variations will retain their saved values."
                confirmLabel="Delete Attribute"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/attribute/delete/${deleteId}`);
                        toast.success('Attribute deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete attribute.'));
                    }
                }}
            />
        </div>
    );
}

export default function Attributes(props: AttributesProps) {
    return (
        <AdminShell
            title="Product Attributes"
            subtitle="Define attributes used for non-food item variation combinations."
        >
            <Head title="Attributes" />
            <AttributesContent {...props} />
        </AdminShell>
    );
}
