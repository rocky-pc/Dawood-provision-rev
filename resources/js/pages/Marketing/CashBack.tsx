import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Coins, Pencil, Plus, Trash2 } from 'lucide-react';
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

interface CashBackRow {
    id: number;
    title: string;
    customer_id?: string | null;
    cashback_type: 'percentage' | 'amount' | string;
    same_user_limit: number;
    total_used: number;
    cashback_amount: number;
    min_purchase: number;
    max_discount: number;
    start_date: string;
    end_date: string;
    status: boolean;
    translations?: TranslationEntry[];
}

interface CashBackProps {
    cashbacks: Paginated<CashBackRow> | CashBackRow[];
    customers?: Array<{ id: number; f_name?: string | null; l_name?: string | null; phone?: string | null }>;
    filters?: {
        search?: string;
        cashback_type?: string;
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

function parseCustomerIds(raw?: string | null): number[] {
    if (!raw) return [];
    try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return parsed.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
        }
    } catch {
        // ignore
    }
    return [];
}

function CashBackContent({ cashbacks, customers = [], filters }: CashBackProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(cashbacks);
    const pagination = !Array.isArray(cashbacks) ? cashbacks : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [typeFilter, setTypeFilter] = useState(filters?.cashback_type ?? 'all');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [cashbackType, setCashbackType] = useState<'percentage' | 'amount'>('percentage');
    const [cashbackAmount, setCashbackAmount] = useState('5');
    const [maxDiscount, setMaxDiscount] = useState('15');
    const [minPurchase, setMinPurchase] = useState('30');
    const [sameUserLimit, setSameUserLimit] = useState('2');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [customerScope, setCustomerScope] = useState<'all' | 'selected'>('all');
    const [selectedCustomerIds, setSelectedCustomerIds] = useState<number[]>([]);

    const applyFilters = (next: { search?: string; cashback_type?: string; page?: number }) => {
        const targetType = next.cashback_type ?? typeFilter;
        router.get(
            '/admin/users/cashback',
            {
                search: (next.search ?? search) || undefined,
                cashback_type: targetType !== 'all' ? targetType : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setCashbackType('percentage');
        setCashbackAmount('5');
        setMaxDiscount('15');
        setMinPurchase('30');
        setSameUserLimit('2');
        setStartDate('');
        setEndDate('');
        setCustomerScope('all');
        setSelectedCustomerIds([]);
    };

    const startEdit = (row: CashBackRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.title;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
            }
        });
        setTitles(map);
        setCashbackType(row.cashback_type === 'amount' ? 'amount' : 'percentage');
        setCashbackAmount(String(row.cashback_amount ?? 0));
        setMaxDiscount(String(row.max_discount ?? 0));
        setMinPurchase(String(row.min_purchase ?? 0));
        setSameUserLimit(String(row.same_user_limit ?? 1));
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        const ids = parseCustomerIds(row.customer_id);
        setCustomerScope(ids.length > 0 ? 'selected' : 'all');
        setSelectedCustomerIds(ids);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Title required', 'Enter a CashBack rule title.');
            return;
        }
        if (Number(cashbackAmount) <= 0) {
            toast.error('Invalid amount', 'CashBack amount must be greater than 0.');
            return;
        }
        if (cashbackType === 'percentage' && Number(cashbackAmount) > 100) {
            toast.error('Invalid percentage', 'CashBack percentage cannot exceed 100%.');
            return;
        }
        if (!startDate || !endDate || endDate < startDate) {
            toast.error('Invalid date range', 'Select valid start and end dates.');
            return;
        }

        const payload = {
            title: defaultTitle,
            lang: locales.map((l) => l.code),
            title_translations: locales.map((l) => titles[l.code] ?? (l.code === primaryCode ? defaultTitle : '')),
            cashback_type: cashbackType,
            cashback_amount: Number(cashbackAmount),
            max_discount: cashbackType === 'percentage' ? Number(maxDiscount || 0) : 0,
            min_purchase: Number(minPurchase || 0),
            same_user_limit: Number(sameUserLimit || 1),
            start_date: startDate,
            end_date: endDate,
            customer_id: customerScope === 'selected' ? selectedCustomerIds : ['all'],
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/users/cashback/update/${editingId}`, payload);
                toast.success('CashBack rule updated');
            } else {
                await axios.post('/admin/users/cashback/store', payload);
                toast.success('CashBack rule created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save CashBack rule.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<CashBackRow>[] = [
        {
            id: 'title',
            header: 'CashBack Rule',
            accessor: (c) => (
                <div>
                    <p className="font-semibold text-slate-900">{c.title}</p>
                    <p className="text-xs text-slate-500 capitalize">
                        {c.cashback_type} · Limit {c.same_user_limit}/user
                    </p>
                </div>
            ),
        },
        {
            id: 'reward',
            header: 'CashBack & Caps',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    <p className="font-semibold text-teal-800">
                        {c.cashback_type === 'percentage' ? `${c.cashback_amount}%` : formatCurrency(c.cashback_amount)}
                    </p>
                    {c.cashback_type === 'percentage' && (
                        <p className="text-slate-500">Max {formatCurrency(c.max_discount)}</p>
                    )}
                    <p className="text-slate-400">Min purchase {formatCurrency(c.min_purchase)}</p>
                </div>
            ),
        },
        {
            id: 'used',
            header: 'Total Used',
            align: 'center',
            accessor: (c) => <span className="tabular-nums font-semibold text-slate-700">{c.total_used ?? 0}</span>,
        },
        {
            id: 'duration',
            header: 'Duration',
            accessor: (c) => (
                <span className="text-xs tabular-nums text-slate-600">
                    {c.start_date?.slice(0, 10)} → {c.end_date?.slice(0, 10)}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(c.status)}
                        label={`Toggle cashback ${c.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/users/cashback/status/${c.id}`, { status: next ? 1 : 0 });
                            toast.success(next ? 'CashBack enabled' : 'CashBack disabled');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={c.status ? 'approved' : 'denied'} label={c.status ? 'Active' : 'Inactive'} />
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
                    title={editingId ? 'Edit CashBack Rule' : 'Create CashBack Rule'}
                    description="Reward customers with wallet cashback upon order completion."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField name={`title_${loc.code}`} label={`CashBack Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                    <input
                                        id={`title_${loc.code}`}
                                        type="text"
                                        value={titles[loc.code] ?? ''}
                                        onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                        placeholder="e.g. Payday 5% Wallet CashBack"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="cashback_type" label="CashBack Type" required>
                        <select
                            id="cashback_type"
                            value={cashbackType}
                            onChange={(e) => setCashbackType(e.target.value as 'percentage' | 'amount')}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="percentage">Percentage (%)</option>
                            <option value="amount">Flat Amount (S$)</option>
                        </select>
                    </FormField>

                    <FormField
                        name="cashback_amount"
                        label={cashbackType === 'percentage' ? 'CashBack (%)' : 'CashBack Amount (S$)'}
                        required
                    >
                        <input
                            id="cashback_amount"
                            type="number"
                            step="0.01"
                            min="0.01"
                            max={cashbackType === 'percentage' ? '100' : undefined}
                            required
                            value={cashbackAmount}
                            onChange={(e) => setCashbackAmount(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    {cashbackType === 'percentage' && (
                        <FormField name="max_discount" label="Max Discount Cap (S$)" required>
                            <input
                                id="max_discount"
                                type="number"
                                step="0.01"
                                min="0"
                                required
                                value={maxDiscount}
                                onChange={(e) => setMaxDiscount(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                            />
                        </FormField>
                    )}

                    <FormField name="min_purchase" label="Minimum Purchase (S$)" required>
                        <input
                            id="min_purchase"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={minPurchase}
                            onChange={(e) => setMinPurchase(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="same_user_limit" label="Same User Limit" required>
                        <input
                            id="same_user_limit"
                            type="number"
                            min="1"
                            required
                            value={sameUserLimit}
                            onChange={(e) => setSameUserLimit(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="start_date" label="Start Date" required>
                        <input
                            id="start_date"
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="end_date" label="End Date" required>
                        <input
                            id="end_date"
                            type="date"
                            required
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    {customers.length > 0 && (
                        <div className="md:col-span-3 space-y-2">
                            <div className="flex flex-wrap items-center gap-4">
                                <p className="text-xs font-medium text-slate-700">Customer Scope:</p>
                                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={customerScope === 'all'}
                                        onChange={() => setCustomerScope('all')}
                                        className="text-teal-700 focus:ring-teal-700"
                                    />
                                    All Customers
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={customerScope === 'selected'}
                                        onChange={() => setCustomerScope('selected')}
                                        className="text-teal-700 focus:ring-teal-700"
                                    />
                                    Specific Customers
                                </label>
                            </div>
                            {customerScope === 'selected' && (
                                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
                                    {customers.map((cust) => {
                                        const active = selectedCustomerIds.includes(cust.id);
                                        const label = `${cust.f_name ?? ''} ${cust.l_name ?? ''}`.trim() || cust.phone || `#${cust.id}`;
                                        return (
                                            <button
                                                key={cust.id}
                                                type="button"
                                                onClick={() =>
                                                    setSelectedCustomerIds((prev) =>
                                                        prev.includes(cust.id) ? prev.filter((x) => x !== cust.id) : [...prev, cust.id],
                                                    )
                                                }
                                                className={`rounded-md border px-2.5 py-1 text-xs ${
                                                    active
                                                        ? 'border-teal-700 bg-teal-50 font-semibold text-teal-900'
                                                        : 'border-slate-200 bg-white text-slate-600'
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {saving ? 'Saving...' : editingId ? 'Update CashBack' : 'Create CashBack'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search cashback rules...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <select
                        value={typeFilter}
                        onChange={(e) => {
                            setTypeFilter(e.target.value);
                            applyFilters({ cashback_type: e.target.value });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="all">All Types</option>
                        <option value="percentage">Percentage</option>
                        <option value="amount">Flat Amount</option>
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
                    icon: <Coins className="h-8 w-8" />,
                    title: 'No CashBack rules configured',
                    description: 'Create percentage or flat wallet cashback incentives above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete CashBack Rule"
                description="Delete this CashBack rule? Ongoing orders will no longer accrue cashback from it."
                confirmLabel="Delete CashBack"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/users/cashback/delete/${deleteId}`, {
                            onSuccess: () => toast.success('CashBack rule deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function CashBack(props: CashBackProps) {
    return (
        <AdminShell
            title="CashBack Offers"
            subtitle="Configure wallet cashback rewards, minimum spend thresholds, and per-customer redemption limits."
        >
            <Head title="CashBack Offers" />
            <CashBackContent {...props} />
        </AdminShell>
    );
}
