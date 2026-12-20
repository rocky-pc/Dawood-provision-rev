import { Head, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Gift, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface WalletBonusRow {
    id: number;
    title: string;
    description?: string | null;
    bonus_type: 'percentage' | 'amount' | string;
    bonus_amount: number;
    minimum_add_amount: number;
    maximum_bonus_amount: number;
    start_date?: string | null;
    end_date?: string | null;
    status: boolean;
}

interface WalletBonusProps {
    bonuses: Paginated<WalletBonusRow> | WalletBonusRow[];
    filters?: { search?: string };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function WalletBonusContent({ bonuses, filters }: WalletBonusProps) {
    const toast = useToast();
    const rows = unwrapRows(bonuses);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const form = useForm({
        title: '',
        description: '',
        bonus_type: 'percentage',
        bonus_amount: '10',
        minimum_add_amount: '20',
        maximum_bonus_amount: '50',
        start_date: '',
        end_date: '',
    });

    const startEdit = (row: WalletBonusRow) => {
        setEditingId(row.id);
        form.setData({
            title: row.title,
            description: row.description ?? '',
            bonus_type: row.bonus_type,
            bonus_amount: String(row.bonus_amount),
            minimum_add_amount: String(row.minimum_add_amount),
            maximum_bonus_amount: String(row.maximum_bonus_amount),
            start_date: row.start_date ? row.start_date.slice(0, 10) : '',
            end_date: row.end_date ? row.end_date.slice(0, 10) : '',
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.post(`/admin/users/customer/wallet/bonus/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset();
                    toast.success('Bonus rule updated');
                },
            });
        } else {
            form.post('/admin/users/customer/wallet/bonus/store', {
                onSuccess: () => {
                    form.reset();
                    toast.success('Bonus rule created');
                },
            });
        }
    };

    const columns: ColumnDef<WalletBonusRow>[] = [
        {
            id: 'title',
            header: 'Bonus Title',
            accessor: (b) => (
                <div>
                    <p className="font-semibold text-slate-900">{b.title}</p>
                    {b.description && <p className="text-xs text-slate-500">{b.description}</p>}
                </div>
            ),
        },
        {
            id: 'bonus',
            header: 'Bonus Value',
            accessor: (b) => (
                <span className="tabular-nums font-semibold text-teal-700">
                    {b.bonus_type === 'percentage' ? `${b.bonus_amount}%` : formatCurrency(b.bonus_amount)}
                </span>
            ),
        },
        {
            id: 'thresholds',
            header: 'Min Add / Max Cap',
            accessor: (b) => (
                <div className="text-xs tabular-nums text-slate-600">
                    <p>Min Add: {formatCurrency(b.minimum_add_amount)}</p>
                    <p>Max Cap: {b.maximum_bonus_amount > 0 ? formatCurrency(b.maximum_bonus_amount) : 'No cap'}</p>
                </div>
            ),
        },
        {
            id: 'window',
            header: 'Validity Window',
            accessor: (b) => (
                <span className="text-xs text-slate-500">
                    {b.start_date ? formatDateTime(b.start_date) : 'Anytime'} →{' '}
                    {b.end_date ? formatDateTime(b.end_date) : 'Ongoing'}
                </span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (b) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(b.status)}
                        label={`Toggle ${b.title}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/users/customer/wallet/bonus/status/${b.id}`, {
                                    id: b.id,
                                    status: next ? 1 : 0,
                                });
                                toast.success('Status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update bonus status.'));
                            }
                        }}
                    />
                    <StatusBadge status={b.status ? 'approved' : 'denied'} label={b.status ? 'Active' : 'Paused'} />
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
                <FormSection title={editingId ? 'Edit Wallet Bonus Rule' : 'Create Wallet Bonus Rule'} columns={3}>
                    <FormField name="title" label="Bonus Title" required error={form.errors.title}>
                        <input
                            id="title"
                            type="text"
                            required
                            value={form.data.title}
                            onChange={(e) => form.setData('title', e.target.value)}
                            placeholder="Top-up S$50 Get 10% Extra"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="bonus_type" label="Bonus Type" required error={form.errors.bonus_type}>
                        <select
                            id="bonus_type"
                            value={form.data.bonus_type}
                            onChange={(e) => form.setData('bonus_type', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="percentage">Percentage (%)</option>
                            <option value="amount">Fixed Amount (S$)</option>
                        </select>
                    </FormField>
                    <FormField
                        name="bonus_amount"
                        label={form.data.bonus_type === 'percentage' ? 'Bonus (%)' : 'Bonus Amount (S$)'}
                        required
                        error={form.errors.bonus_amount}
                    >
                        <input
                            id="bonus_amount"
                            type="number"
                            step="0.01"
                            min="0.01"
                            required
                            value={form.data.bonus_amount}
                            onChange={(e) => form.setData('bonus_amount', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="minimum_add_amount" label="Minimum Add Amount (S$)" required error={form.errors.minimum_add_amount}>
                        <input
                            id="minimum_add_amount"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={form.data.minimum_add_amount}
                            onChange={(e) => form.setData('minimum_add_amount', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="maximum_bonus_amount" label="Max Bonus Cap (S$)" error={form.errors.maximum_bonus_amount}>
                        <input
                            id="maximum_bonus_amount"
                            type="number"
                            step="0.01"
                            min="0"
                            value={form.data.maximum_bonus_amount}
                            onChange={(e) => form.setData('maximum_bonus_amount', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <div className="grid grid-cols-2 gap-2">
                        <FormField name="start_date" label="Start Date" required error={form.errors.start_date}>
                            <input
                                id="start_date"
                                type="date"
                                required
                                value={form.data.start_date}
                                onChange={(e) => form.setData('start_date', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="end_date" label="End Date" required error={form.errors.end_date}>
                            <input
                                id="end_date"
                                type="date"
                                required
                                value={form.data.end_date}
                                onChange={(e) => form.setData('end_date', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                            />
                        </FormField>
                    </div>
                    <FormField name="description" label="Short Description" className="md:col-span-3" error={form.errors.description}>
                        <input
                            id="description"
                            type="text"
                            value={form.data.description}
                            onChange={(e) => form.setData('description', e.target.value)}
                            placeholder="Shown on customer wallet top-up banner"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={() => {
                                setEditingId(null);
                                form.reset();
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800"
                    >
                        <Plus className="h-4 w-4" />
                        {editingId ? 'Save Changes' : 'Create Bonus Rule'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search bonus rules...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            '/admin/users/customer/wallet/bonus',
                            { search: val || undefined },
                            { preserveState: true, replace: true },
                        );
                    },
                }}
                pagination={
                    !Array.isArray(bonuses)
                        ? {
                              currentPage: bonuses.current_page,
                              perPage: bonuses.per_page,
                              total: bonuses.total,
                              lastPage: bonuses.last_page,
                              onPageChange: (p) =>
                                  router.get(
                                      '/admin/users/customer/wallet/bonus',
                                      { search: search || undefined, page: p },
                                      { preserveState: true, replace: true },
                                  ),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Gift className="h-8 w-8" />,
                    title: 'No wallet bonus rules',
                    description: 'Create promotional wallet top-up bonuses for customers.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Wallet Bonus"
                description="Delete this wallet bonus rule? Existing credited transactions are not affected."
                confirmLabel="Delete Rule"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/users/customer/wallet/bonus/delete/${deleteId}`, {
                            data: { id: deleteId },
                        });
                    }
                }}
            />
        </div>
    );
}

export default function WalletBonus(props: WalletBonusProps) {
    return (
        <AdminShell
            title="Customer Wallet Bonus Rules"
            subtitle="Configure percentage or fixed top-up bonuses with minimum deposit thresholds and caps."
        >
            <Head title="Wallet Bonus Rules" />
            <WalletBonusContent {...props} />
        </AdminShell>
    );
}
