import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    BadgePercent,
    CheckCircle2,
    Download,
    Loader2,
    PauseCircle,
    Pencil,
    Plus,
    Receipt,
    Trash2,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface TaxRateRow {
    id: number;
    name: string;
    tax_rate: number;
    country_code?: string | null;
    is_default?: boolean;
    is_active: boolean;
    updated_at?: string | null;
    created_at?: string | null;
}

interface TaxRatesProps {
    taxVats?: Paginated<TaxRateRow> | TaxRateRow[];
    taxes?: Paginated<TaxRateRow> | TaxRateRow[];
    countryType?: 'single' | 'multi' | string;
    filters?: {
        search?: string;
        country_code?: string;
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

function RatesContent({ taxVats, taxes, countryType = 'single', filters }: TaxRatesProps) {
    const toast = useToast();
    const source = taxVats ?? taxes;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [name, setName] = useState('');
    const [taxRate, setTaxRate] = useState('');
    const [countryCode, setCountryCode] = useState(filters?.country_code ?? 'SG');
    const [isActive, setIsActive] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const kpi = useMemo(() => {
        const total = pagination?.total ?? rows.length;
        const active = rows.filter((r) => Boolean(r.is_active)).length;
        const inactive = rows.filter((r) => !Boolean(r.is_active)).length;
        const highest = rows.reduce((max, r) => Math.max(max, Number(r.tax_rate || 0)), 0);
        return { total, active, inactive, highest };
    }, [pagination, rows]);

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/taxvat/get-taxvat-data',
            {
                search: val || undefined,
                country_code: filters?.country_code || undefined,
                page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setName('');
        setTaxRate('');
        setIsActive(true);
    };

    const startEdit = (row: TaxRateRow) => {
        setEditingId(row.id);
        setName(row.name);
        setTaxRate(String(row.tax_rate));
        if (row.country_code) setCountryCode(row.country_code);
        setIsActive(Boolean(row.is_active));
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const trimmedName = name.trim();
        const rateNum = Number(taxRate);
        if (!trimmedName) {
            toast.error('Tax name required', 'Enter a tax/VAT label (e.g. Singapore GST).');
            return;
        }
        if (!Number.isFinite(rateNum) || rateNum < 0 || rateNum > 100) {
            toast.error('Invalid tax rate', 'Enter a percentage between 0 and 100.');
            return;
        }

        const payload = {
            name: trimmedName,
            tax_rate: rateNum,
            country_code: countryType !== 'single' ? countryCode.trim() || null : null,
            status: isActive ? 1 : 0,
            is_active: isActive ? 1 : 0,
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.put(`/taxvat/update-taxvat-data/${editingId}`, payload);
                toast.success('Tax rate updated', `${trimmedName} (${rateNum}%) saved.`);
            } else {
                await axios.post('/taxvat/add-taxvat-data', payload);
                toast.success('Tax rate created', `${trimmedName} (${rateNum}%) added.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save tax / VAT rate.'));
        } finally {
            setSaving(false);
        }
    };

    const exportUrl = (type: 'excel' | 'csv') => {
        const params = new URLSearchParams({ type });
        if (search.trim()) params.set('search', search.trim());
        if (filters?.country_code) params.set('country_code', filters.country_code);
        return `/taxvat/export-taxvat?${params.toString()}`;
    };

    const columns: ColumnDef<TaxRateRow>[] = [
        {
            id: 'id',
            header: 'ID',
            width: '80px',
            accessor: (t) => <span className="font-mono text-xs text-slate-500">#{t.id}</span>,
        },
        {
            id: 'name',
            header: 'Tax / VAT Name',
            accessor: (t) => (
                <div className="flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-teal-700 shrink-0" />
                    <div>
                        <p className="font-semibold text-slate-900">{t.name}</p>
                        {t.country_code && (
                            <span className="text-[11px] font-mono text-slate-500">{t.country_code}</span>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'tax_rate',
            header: 'Rate (%)',
            align: 'right',
            accessor: (t) => (
                <span className="inline-flex items-center rounded-md bg-teal-50 px-2.5 py-1 text-xs font-bold tabular-nums text-teal-800">
                    {Number(t.tax_rate).toFixed(2).replace(/\.00$/, '')}%
                </span>
            ),
        },
        {
            id: 'updated_at',
            header: 'Last Updated',
            accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.updated_at)}</span>,
        },
        {
            id: 'status',
            header: 'Active',
            align: 'center',
            accessor: (t) => (
                <div className="inline-flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(t.is_active)}
                        label={`Toggle status for ${t.name}`}
                        confirm={{
                            title: t.is_active ? `Turn off "${t.name}"?` : `Turn on "${t.name}"?`,
                            description: 'Changing VAT active status affects tax calculation and reports.',
                            confirmLabel: t.is_active ? 'Turn Off' : 'Turn On',
                        }}
                        onToggle={async () => {
                            try {
                                await axios.post(`/taxvat/update-taxvat-status/${t.id}`);
                                toast.success('Tax status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update tax status.'));
                            }
                        }}
                    />
                    <StatusBadge status={t.is_active ? 'approved' : 'offline'} label={t.is_active ? 'Active' : 'Off'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (t) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(t)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit tax rate"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(t.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete tax rate"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-6">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Tax Rules</span>
                        <Receipt className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{kpi.total}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Active Rules</span>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-700">{kpi.active}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Inactive Rules</span>
                        <PauseCircle className="h-4 w-4 text-slate-400" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-700">{kpi.inactive}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Highest Rate</span>
                        <BadgePercent className="h-4 w-4 text-sky-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-sky-700">{kpi.highest}%</p>
                </div>
            </div>

            {/* Create / Edit Tax Rate Form */}
            <form onSubmit={submit}>
                <FormSection
                    title={editingId ? `Edit Tax / VAT Rate #${editingId}` : 'Add New Tax / VAT Rate'}
                    description="Create reusable tax/VAT rate rules (e.g. Singapore GST 9%) for order, product, category, and additional charges."
                    columns={countryType !== 'single' ? 3 : 2}
                >
                    <FormField name="name" label="Tax / VAT Name" required>
                        <input
                            id="name"
                            type="text"
                            required
                            maxLength={50}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="e.g. GST 9%"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    <FormField name="tax_rate" label="Tax Rate (%)" required>
                        <input
                            id="tax_rate"
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            required
                            value={taxRate}
                            onChange={(e) => setTaxRate(e.target.value)}
                            placeholder="9.00"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                        />
                    </FormField>

                    {countryType !== 'single' && (
                        <FormField name="country_code" label="Country Code">
                            <input
                                id="country_code"
                                type="text"
                                maxLength={20}
                                value={countryCode}
                                onChange={(e) => setCountryCode(e.target.value)}
                                placeholder="SG"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>
                    )}

                    <div className="md:col-span-full flex flex-wrap items-center justify-between gap-3 pt-1">
                        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isActive}
                                onChange={(e) => setIsActive(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Active immediately
                        </label>

                        <div className="flex items-center gap-2">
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
                                type="button"
                                onClick={resetForm}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Reset
                            </button>
                            <button
                                type="submit"
                                disabled={saving}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                                {editingId ? 'Update Rate' : 'Add Tax Rate'}
                            </button>
                        </div>
                    </div>
                </FormSection>
            </form>

            {/* Tax Rates Table */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search by tax name or rate...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <a
                            href={exportUrl('excel')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <a
                            href={exportUrl('csv')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            CSV
                        </a>
                    </div>
                }
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              lastPage: pagination.last_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Receipt className="h-8 w-8" />,
                    title: 'No tax / VAT rates configured',
                    description: 'Add your first tax rate above (e.g. Singapore GST 9%).',
                }}
            />

            {/* Delete ConfirmModal */}
            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(open) => !open && setDeleteId(null)}
                title="Delete Tax / VAT Rate?"
                description="Deleting this tax rate removes it from future selections. Existing order tax records remain intact."
                confirmLabel="Delete Rate"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId === null) return;
                    try {
                        await axios.delete(`/taxvat/delete-taxvat-data/${deleteId}`);
                        toast.success('Tax rate deleted');
                        if (editingId === deleteId) resetForm();
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to delete tax rate.'));
                    }
                }}
            />
        </div>
    );
}

export default function Rates(props: TaxRatesProps) {
    return (
        <AdminShell
            title="Tax / VAT Rates"
            subtitle="Manage GST / VAT rate rules used across orders, products, categories, and additional charges."
        >
            <Head title="Tax / VAT Rates" />
            <RatesContent {...props} />
        </AdminShell>
    );
}
