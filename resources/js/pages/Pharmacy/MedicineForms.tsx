import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, Pencil, Pill, Plus, Trash2 } from 'lucide-react';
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

interface MedicineFormRow {
    id: number;
    name: string;
    status: boolean;
    items_count?: number;
    translations?: TranslationEntry[];
}

interface MedicineFormsProps {
    forms?: Paginated<MedicineFormRow> | MedicineFormRow[];
    medicineForms?: Paginated<MedicineFormRow> | MedicineFormRow[];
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

function MedicineFormsContent({ forms, medicineForms: rawMedicineForms, usageStats = {}, filters }: MedicineFormsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const medicineForms = forms ?? rawMedicineForms ?? [];
    const rows = unwrapRows(medicineForms);
    const pagination = !Array.isArray(medicineForms) ? medicineForms : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [names, setNames] = useState<Record<string, string>>({});

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/medicine-form', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
    };

    const startEdit = (row: MedicineFormRow) => {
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
            toast.error('Medicine form required', 'Enter a dosage form name (e.g. Tablet, Syrup, Cream).');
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
                await axios.post(`/admin/medicine-form/update/${editingId}`, payload);
                toast.success('Medicine form updated');
            } else {
                await axios.post('/admin/medicine-form/store', payload);
                toast.success('Medicine form added');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save medicine form.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<MedicineFormRow>[] = [
        { id: 'id', header: 'ID', width: '80px', accessor: (f) => <span className="font-mono text-xs text-slate-500">#{f.id}</span> },
        { id: 'name', header: 'Dosage / Medicine Form', accessor: (f) => <span className="font-semibold text-slate-900">{f.name}</span> },
        {
            id: 'usage',
            header: 'Medicines Using',
            align: 'center',
            accessor: (f) => (
                <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-700">
                    {usageStats[f.id] ?? f.items_count ?? 0}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (f) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(f.status)}
                        label={`Toggle status for ${f.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/medicine-form/status/${f.id}`, { status: next ? 1 : 0 });
                                toast.success('Medicine form status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update status.'));
                            }
                        }}
                    />
                    <StatusBadge status={f.status ? 'online' : 'offline'} label={f.status ? 'Active' : 'Inactive'} />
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
                    title={editingId ? `Edit Medicine Form #${editingId}` : 'Add Medicine Form'}
                    description="Dosage delivery formats (e.g. Tablet, Capsule, Syrup, Drops, Inhaler, Ointment)."
                    columns={1}
                >
                    <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                        {(locale) => (
                            <FormField
                                name={`form_name_${locale.code}`}
                                label={`Form Name (${locale.label})`}
                                required={locale.code === locales[0]?.code}
                            >
                                <input
                                    id={`form_name_${locale.code}`}
                                    type="text"
                                    value={names[locale.code] ?? ''}
                                    onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                    placeholder="e.g. Tablet, Syrup, Capsule"
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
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
                            {saving ? 'Saving...' : editingId ? 'Update Form' : 'Add Form'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search medicine forms...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <a
                            href="/admin/medicine-form/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <a
                            href="/admin/medicine-form/export/csv"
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
                    icon: <Pill className="h-8 w-8" />,
                    title: 'No medicine forms defined',
                    description: 'Create dosage forms above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Medicine Form"
                description="Remove this medicine dosage form?"
                confirmLabel="Delete"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/medicine-form/delete/${deleteId}`);
                        toast.success('Medicine form deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete medicine form.'));
                    }
                }}
            />
        </div>
    );
}

export default function MedicineForms(props: MedicineFormsProps) {
    return (
        <AdminShell
            title="Medicine Forms"
            subtitle="Manage dosage forms (Tablets, Syrups, Capsules, Injections) for pharmacy items."
        >
            <Head title="Medicine Forms" />
            <MedicineFormsContent {...props} />
        </AdminShell>
    );
}
