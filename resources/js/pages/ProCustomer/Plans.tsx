import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import { Crown, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface ProPlanRow {
    id: number;
    plan_name: string;
    plan_type: 'free_trial' | 'paid' | string;
    price: number;
    duration: number;
    status: boolean;
}

interface ProPlansProps {
    plans: Paginated<ProPlanRow> | ProPlanRow[];
    featureEnabled?: boolean;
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

function PlansContent({ plans, featureEnabled = true }: ProPlansProps) {
    const toast = useToast();
    const rows = unwrapRows(plans);
    const [proEnabled, setProEnabled] = useState(Boolean(featureEnabled));
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const form = useForm({
        plan_name: '',
        plan_type: 'paid',
        price: '9.90',
        duration: '30',
    });

    const startEdit = (p: ProPlanRow) => {
        setEditingId(p.id);
        form.setData({
            plan_name: p.plan_name,
            plan_type: p.plan_type,
            price: String(p.price),
            duration: String(p.duration),
        });
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (editingId) {
            form.put(`/admin/pro-customer/plan/update/${editingId}`, {
                onSuccess: () => {
                    setEditingId(null);
                    form.reset();
                    toast.success('Plan updated');
                },
            });
        } else {
            form.post('/admin/pro-customer/plan/store', {
                onSuccess: () => {
                    form.reset();
                    toast.success('ProCustomer plan created');
                },
            });
        }
    };

    const columns: ColumnDef<ProPlanRow>[] = [
        {
            id: 'name',
            header: 'Plan Name',
            accessor: (p) => (
                <div className="flex items-center gap-2">
                    <Crown className="h-4 w-4 text-amber-500 shrink-0" />
                    <span className="font-semibold text-slate-900">{p.plan_name}</span>
                </div>
            ),
        },
        {
            id: 'type',
            header: 'Plan Type',
            accessor: (p) => (
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium capitalize text-slate-700">
                    {p.plan_type.replace(/_/g, ' ')}
                </span>
            ),
        },
        {
            id: 'price',
            header: 'Price',
            align: 'right',
            accessor: (p) => <span className="tabular-nums font-semibold">{formatCurrency(p.price)}</span>,
        },
        {
            id: 'duration',
            header: 'Duration',
            align: 'center',
            accessor: (p) => <span className="tabular-nums text-xs text-slate-700">{p.duration} days</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (p) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(p.status)}
                        label={`Toggle status for ${p.plan_name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/pro-customer/plan/status/${p.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success('Plan status updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update plan status.'));
                            }
                        }}
                    />
                    <StatusBadge status={p.status ? 'approved' : 'denied'} label={p.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (p) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(p.id)}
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
            {/* Master Toggle + Quick Navigation */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                        <Crown className="h-5 w-5" />
                    </div>
                    <div>
                        <p className="text-sm font-semibold text-slate-900">ProCustomer Membership Program</p>
                        <p className="text-xs text-slate-500">
                            Master switch controlling ProCustomer sign-ups and benefits across the storefront.
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
                        <span className="text-xs font-medium text-slate-700">Program Active:</span>
                        <StatusToggle
                            checked={proEnabled}
                            label="Toggle ProCustomer master status"
                            onToggle={async (next) => {
                                try {
                                    await axios.post('/admin/users/customer/settings', {
                                        pro_member_status: next ? 1 : 0,
                                    });
                                    setProEnabled(next);
                                    toast.success('Master status updated');
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update master status.'));
                                }
                            }}
                        />
                    </div>
                    <Link
                        href="/admin/pro-customer/benefits"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Benefits Setup
                    </Link>
                    <Link
                        href="/admin/pro-customer/list"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Subscribers
                    </Link>
                    <Link
                        href="/admin/pro-customer/transactions"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        Transactions
                    </Link>
                    <Link
                        href="/admin/pro-customer/additional-setup"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        FAQs & Terms
                    </Link>
                </div>
            </div>

            {/* Plan Form */}
            <form onSubmit={submit} className="space-y-4">
                <FormSection title={editingId ? 'Edit ProCustomer Plan' : 'Add ProCustomer Plan'} columns={2}>
                    <FormField name="plan_name" label="Plan Name" required error={form.errors.plan_name}>
                        <input
                            id="plan_name"
                            type="text"
                            required
                            value={form.data.plan_name}
                            onChange={(e) => form.setData('plan_name', e.target.value)}
                            placeholder="Dawood Pro Monthly"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                    <FormField name="plan_type" label="Plan Type" required error={form.errors.plan_type}>
                        <select
                            id="plan_type"
                            value={form.data.plan_type}
                            onChange={(e) => {
                                const val = e.target.value;
                                form.setData({
                                    ...form.data,
                                    plan_type: val,
                                    duration: val === 'free_trial' ? '14' : form.data.duration,
                                    price: val === 'free_trial' ? '0' : form.data.price,
                                });
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="paid">Paid Plan</option>
                            <option value="free_trial">Free Trial</option>
                        </select>
                    </FormField>
                    <FormField name="price" label="Price (S$)" required error={form.errors.price}>
                        <input
                            id="price"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            disabled={form.data.plan_type === 'free_trial'}
                            value={form.data.price}
                            onChange={(e) => form.setData('price', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
                        />
                    </FormField>
                    <FormField name="duration" label="Duration (Days)" required error={form.errors.duration}>
                        <input
                            id="duration"
                            type="number"
                            min="1"
                            required
                            value={form.data.duration}
                            onChange={(e) => form.setData('duration', e.target.value)}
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
                        {editingId ? 'Save Changes' : 'Add Plan'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                emptyState={{
                    icon: <Crown className="h-8 w-8" />,
                    title: 'No ProCustomer plans created',
                    description: 'Create membership tiers to offer recurring perks to loyal Singapore shoppers.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete ProCustomer Plan"
                description="Delete this plan? Existing active subscribers will remain until their current period expires."
                confirmLabel="Delete Plan"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/pro-customer/plan/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function Plans(props: ProPlansProps) {
    return (
        <AdminShell
            title="ProCustomer Subscription Plans"
            subtitle="Configure customer VIP membership tiers, billing cycles, and master program availability."
        >
            <Head title="ProCustomer Plans" />
            <PlansContent {...props} />
        </AdminShell>
    );
}
