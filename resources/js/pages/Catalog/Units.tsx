import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, Pencil, Plus, Ruler, Trash2 } from 'lucide-react';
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

interface UnitRow {
    id: number;
    unit: string;
    translations?: TranslationEntry[];
}

interface UnitsProps {
    units: Paginated<UnitRow> | UnitRow[];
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

function UnitsContent({ units, filters }: UnitsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(units);
    const pagination = !Array.isArray(units) ? units : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [unitNames, setUnitNames] = useState<Record<string, string>>({});

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/unit', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const resetForm = () => {
        setEditingId(null);
        setUnitNames({});
    };

    const startEdit = (row: UnitRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.unit;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'unit')?.value ?? '';
            }
        });
        setUnitNames(map);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultUnit = (unitNames[primaryCode] ?? '').trim();
        if (!defaultUnit) {
            toast.error('Unit name required', 'Enter a measurement unit (e.g. kg, pcs, box).');
            return;
        }

        const payload = {
            unit: defaultUnit,
            lang: locales.map((l) => l.code),
            unit_translations: locales.map((l) => unitNames[l.code] ?? (l.code === primaryCode ? defaultUnit : '')),
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.put(`/admin/unit/update/${editingId}`, payload);
                toast.success('Unit updated');
            } else {
                await axios.post('/admin/unit/store', payload);
                toast.success('Unit created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save unit.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<UnitRow>[] = [
        { id: 'id', header: 'ID', width: '80px', accessor: (u) => <span className="font-mono text-xs text-slate-500">#{u.id}</span> },
        { id: 'unit', header: 'Unit Label', accessor: (u) => <span className="font-semibold text-slate-900">{u.unit}</span> },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (u) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(u)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(u.id)}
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
                    title={editingId ? `Edit Unit #${editingId}` : 'Add Measurement Unit'}
                    description="Units displayed alongside product prices and quantities (kg, g, ml, pcs, strip, bottle)."
                    columns={1}
                >
                    <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                        {(locale) => (
                            <FormField
                                name={`unit_${locale.code}`}
                                label={`Unit Name (${locale.label})`}
                                required={locale.code === locales[0]?.code}
                            >
                                <input
                                    id={`unit_${locale.code}`}
                                    type="text"
                                    value={unitNames[locale.code] ?? ''}
                                    onChange={(e) => setUnitNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                    placeholder="e.g. kg, pcs, pack, bottle"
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
                            {saving ? 'Saving...' : editingId ? 'Update Unit' : 'Add Unit'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search units...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <a
                            href="/admin/unit/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <a
                            href="/admin/unit/export/csv"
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
                    icon: <Ruler className="h-8 w-8" />,
                    title: 'No units defined',
                    description: 'Add standard units above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Unit"
                description="Are you sure you want to remove this unit?"
                confirmLabel="Delete Unit"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/unit/delete/${deleteId}`);
                        toast.success('Unit deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete unit.'));
                    }
                }}
            />
        </div>
    );
}

export default function Units(props: UnitsProps) {
    return (
        <AdminShell title="Measurement Units" subtitle="Manage product packaging and weight units across modules.">
            <Head title="Units" />
            <UnitsContent {...props} />
        </AdminShell>
    );
}
