import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { HeartPulse, Pencil, Plus, Trash2 } from 'lucide-react';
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

interface CommonConditionRow {
    id: number;
    name: string;
    status: boolean;
    items_count?: number;
    translations?: TranslationEntry[];
}

interface CommonConditionsProps {
    conditions: Paginated<CommonConditionRow> | CommonConditionRow[];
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

function CommonConditionsContent({ conditions, filters }: CommonConditionsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(conditions);
    const pagination = !Array.isArray(conditions) ? conditions : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);
    const [names, setNames] = useState<Record<string, string>>({});

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/common-condition', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
    };

    const startEdit = (row: CommonConditionRow) => {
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
            toast.error('Condition name required', 'Enter a medical condition name.');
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
                await axios.post(`/admin/common-condition/update/${editingId}`, payload);
                toast.success('Common condition updated');
            } else {
                await axios.post('/admin/common-condition/store', payload);
                toast.success('Common condition added');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save condition.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<CommonConditionRow>[] = [
        { id: 'id', header: 'ID', width: '80px', accessor: (c) => <span className="font-mono text-xs text-slate-500">#{c.id}</span> },
        { id: 'name', header: 'Condition Name', accessor: (c) => <span className="font-semibold text-slate-900">{c.name}</span> },
        {
            id: 'items',
            header: 'Medicines Linked',
            align: 'center',
            accessor: (c) => <span className="tabular-nums text-xs text-slate-700">{c.items_count ?? 0}</span>,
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
                                await axios.post(`/admin/common-condition/status/${c.id}`, { status: next ? 1 : 0 });
                                toast.success('Condition status updated');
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
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? `Edit Common Condition #${editingId}` : 'Add Common Condition'}
                    description="Health conditions customers can browse by (e.g. Fever & Pain, Allergy, Diabetes, Skin Care)."
                    columns={1}
                >
                    <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                        {(locale) => (
                            <FormField
                                name={`cond_name_${locale.code}`}
                                label={`Condition Name (${locale.label})`}
                                required={locale.code === locales[0]?.code}
                            >
                                <input
                                    id={`cond_name_${locale.code}`}
                                    type="text"
                                    value={names[locale.code] ?? ''}
                                    onChange={(e) => setNames((prev) => ({ ...prev, [locale.code]: e.target.value }))}
                                    placeholder="e.g. Cold & Flu, Digestive Health"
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
                            {saving ? 'Saving...' : editingId ? 'Update Condition' : 'Add Condition'}
                        </button>
                    </div>
                </FormSection>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search conditions...',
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
                    icon: <HeartPulse className="h-8 w-8" />,
                    title: 'No common conditions defined',
                    description: 'Create health conditions above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Common Condition"
                description="Remove this common condition from the pharmacy taxonomy?"
                confirmLabel="Delete"
                onConfirm={async () => {
                    if (!deleteId) return;
                    try {
                        await axios.delete(`/admin/common-condition/delete/${deleteId}`);
                        toast.success('Common condition deleted');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete condition.'));
                    }
                }}
            />
        </div>
    );
}

export default function CommonConditions(props: CommonConditionsProps) {
    return (
        <AdminShell
            title="Common Conditions"
            subtitle="Manage symptom and condition tags for the Pharmacy module."
        >
            <Head title="Common Conditions" />
            <CommonConditionsContent {...props} />
        </AdminShell>
    );
}
