import { Head, Link, router } from '@inertiajs/react';
import { Ban, Crown, Plus, RefreshCw, Repeat, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface SubscriberRow {
    id: number;
    user_id: number;
    plan_id: number;
    plan_name: string;
    plan_type: string;
    plan_price: number;
    start_at?: string | null;
    end_at?: string | null;
    status: 'active' | 'canceled' | 'expired' | string;
    auto_renew?: boolean;
    user?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null; email?: string | null } | null;
}

interface PlanOption {
    id: number;
    plan_name: string;
    plan_type: string;
    price: number;
    duration: number;
}

interface CustomerOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
}

interface SubscribersProps {
    stats?: {
        total_subscribers?: number;
        active_subscribers?: number;
        expired_subscribers?: number;
    };
    subscriptions: Paginated<SubscriberRow>;
    plans: PlanOption[];
    customers?: CustomerOption[];
    filters?: {
        search?: string;
        tab?: string;
        subscription_status?: string;
    };
}

type DrawerMode = 'start' | 'renew' | 'shift';

function SubscribersContent({ stats, subscriptions, plans, customers = [], filters }: SubscribersProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters?.subscription_status ?? '');

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [drawerMode, setDrawerMode] = useState<DrawerMode>('start');
    const [selectedSub, setSelectedSub] = useState<SubscriberRow | null>(null);
    const [targetUserId, setTargetUserId] = useState(customers[0]?.id ? String(customers[0].id) : '');
    const [targetPlanId, setTargetPlanId] = useState(plans[0]?.id ? String(plans[0].id) : '');
    const [paymentMethod, setPaymentMethod] = useState<'manual' | 'wallet'>('manual');
    const [cancelTarget, setCancelTarget] = useState<SubscriberRow | null>(null);

    const applyFilters = (next: { search?: string; subscription_status?: string; page?: number }) => {
        router.get(
            '/admin/pro-customer/list',
            {
                search: (next.search ?? search) || undefined,
                subscription_status: (next.subscription_status ?? statusFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const openDrawer = (mode: DrawerMode, sub?: SubscriberRow) => {
        setDrawerMode(mode);
        setSelectedSub(sub ?? null);
        if (sub) {
            setTargetUserId(String(sub.user_id));
            const altPlan =
                mode === 'shift'
                    ? plans.find((p) => p.id !== sub.plan_id) ?? plans[0]
                    : plans.find((p) => p.id === sub.plan_id) ?? plans[0];
            setTargetPlanId(altPlan ? String(altPlan.id) : '');
        } else {
            setTargetPlanId(plans[0]?.id ? String(plans[0].id) : '');
        }
        setDrawerOpen(true);
    };

    const submitDrawer = (e: FormEvent) => {
        e.preventDefault();
        if (!targetPlanId) {
            toast.error('Plan required', 'Select a ProCustomer plan.');
            return;
        }
        if (drawerMode === 'start' && !targetUserId) {
            toast.error('Customer required', 'Select a customer.');
            return;
        }

        router.post(
            '/admin/pro-customer/subscriber/action',
            {
                action: drawerMode,
                user_id: drawerMode === 'start' ? Number(targetUserId) : undefined,
                subscription_id: drawerMode !== 'start' ? selectedSub?.id : undefined,
                plan_id: Number(targetPlanId),
                payment_method: paymentMethod,
            },
            {
                onSuccess: () => {
                    setDrawerOpen(false);
                    toast.success(`Subscription ${drawerMode} completed`);
                },
            },
        );
    };

    const columns: ColumnDef<SubscriberRow>[] = [
        {
            id: 'customer',
            header: 'Subscriber',
            accessor: (s) => (
                <div>
                    <Link
                        href={`/admin/users/customer/view/${s.user_id}`}
                        className="font-semibold text-slate-900 hover:text-teal-700"
                    >
                        {s.user ? `${s.user.f_name ?? ''} ${s.user.l_name ?? ''}`.trim() : `Customer #${s.user_id}`}
                    </Link>
                    <p className="text-xs text-slate-500">
                        {s.user?.phone ?? '—'} · {s.user?.email ?? ''}
                    </p>
                </div>
            ),
        },
        {
            id: 'plan',
            header: 'Plan',
            accessor: (s) => (
                <div className="text-xs">
                    <p className="font-semibold text-slate-900">{s.plan_name}</p>
                    <p className="capitalize text-slate-500">
                        {s.plan_type.replace(/_/g, ' ')} · {formatCurrency(s.plan_price)}
                    </p>
                </div>
            ),
        },
        {
            id: 'period',
            header: 'Subscription Window',
            accessor: (s) => (
                <div className="text-xs text-slate-600">
                    <p>Start: {formatDateTime(s.start_at)}</p>
                    <p>End: {formatDateTime(s.end_at)}</p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (s) => (
                <StatusBadge
                    status={s.status === 'active' ? 'approved' : s.status === 'canceled' ? 'canceled' : 'denied'}
                    label={s.status}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Manage',
            align: 'right',
            accessor: (s) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => openDrawer('renew', s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        title="Renew subscription"
                    >
                        <RefreshCw className="h-3 w-3" />
                        Renew
                    </button>
                    <button
                        type="button"
                        onClick={() => openDrawer('shift', s)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        title="Shift to another plan"
                    >
                        <Repeat className="h-3 w-3" />
                        Shift
                    </button>
                    {s.status === 'active' && (
                        <button
                            type="button"
                            onClick={() => setCancelTarget(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                        >
                            <Ban className="h-3 w-3" />
                            Cancel
                        </button>
                    )}
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {stats && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Total Subscribers</p>
                        <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{stats.total_subscribers ?? subscriptions.total}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Active Members</p>
                        <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">{stats.active_subscribers ?? 0}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Expired / Canceled</p>
                        <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">{stats.expired_subscribers ?? 0}</p>
                    </div>
                </div>
            )}

            <DataTable
                columns={columns}
                data={subscriptions.data}
                search={{
                    value: search,
                    placeholder: 'Search subscriber name, phone, plan...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                applyFilters({ subscription_status: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Status</option>
                            <option value="active">Active</option>
                            <option value="expired">Expired</option>
                            <option value="canceled">Canceled</option>
                        </select>
                        <button
                            type="button"
                            onClick={() => openDrawer('start')}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Start Subscription
                        </button>
                    </div>
                }
                pagination={{
                    currentPage: subscriptions.current_page,
                    perPage: subscriptions.per_page,
                    total: subscriptions.total,
                    lastPage: subscriptions.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <Crown className="h-8 w-8" />,
                    title: 'No ProCustomer subscribers found',
                    description: 'Enroll customers manually or view customer Pro sign-ups here.',
                }}
            />

            {/* Start / Renew / Shift Action Drawer */}
            {drawerOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40">
                    <div className="flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl border-l border-slate-200">
                        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">
                                    {drawerMode === 'start'
                                        ? 'Start New ProCustomer Subscription'
                                        : drawerMode === 'renew'
                                          ? 'Renew ProCustomer Subscription'
                                          : 'Shift ProCustomer Plan'}
                                </h2>
                                {selectedSub && (
                                    <p className="text-xs text-slate-500">
                                        {selectedSub.user?.f_name ?? `Customer #${selectedSub.user_id}`} · Current:{' '}
                                        {selectedSub.plan_name}
                                    </p>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setDrawerOpen(false)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={submitDrawer} className="flex-1 overflow-y-auto p-5 space-y-4">
                            {drawerMode === 'start' && (
                                <FormField name="user_id" label="Select Customer" required>
                                    <select
                                        id="user_id"
                                        required
                                        value={targetUserId}
                                        onChange={(e) => setTargetUserId(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    >
                                        <option value="">Choose customer...</option>
                                        {customers.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {`${c.f_name ?? ''} ${c.l_name ?? ''}`.trim()} ({c.phone ?? `#${c.id}`})
                                            </option>
                                        ))}
                                    </select>
                                </FormField>
                            )}

                            <FormField name="plan_id" label="Target ProCustomer Plan" required>
                                <select
                                    id="plan_id"
                                    required
                                    value={targetPlanId}
                                    onChange={(e) => setTargetPlanId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    <option value="">Choose a plan...</option>
                                    {plans.map((p) => (
                                        <option key={p.id} value={p.id}>
                                            {p.plan_name} — {formatCurrency(p.price)} / {p.duration}d
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="payment_method" label="Payment Settlement">
                                <select
                                    id="payment_method"
                                    value={paymentMethod}
                                    onChange={(e) => setPaymentMethod(e.target.value as 'manual' | 'wallet')}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    <option value="manual">Manual / Admin Granted</option>
                                    <option value="wallet">Deduct from Customer Wallet</option>
                                </select>
                            </FormField>

                            <div className="pt-4 flex items-center justify-end gap-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setDrawerOpen(false)}
                                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                                >
                                    {drawerMode === 'start'
                                        ? 'Start Subscription'
                                        : drawerMode === 'renew'
                                          ? 'Confirm Renewal'
                                          : 'Shift Plan'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={cancelTarget !== null}
                onOpenChange={(o) => !o && setCancelTarget(null)}
                title="Cancel ProCustomer Subscription"
                description={`Cancel membership for ${cancelTarget?.user?.f_name ?? `Customer #${cancelTarget?.user_id ?? ''}`}?`}
                confirmLabel="Cancel Subscription"
                tone="danger"
                onConfirm={async () => {
                    if (!cancelTarget) return;
                    router.post('/admin/pro-customer/subscriber/action', {
                        action: 'cancel',
                        subscription_id: cancelTarget.id,
                    });
                }}
            />
        </div>
    );
}

export default function Subscribers(props: SubscribersProps) {
    return (
        <AdminShell
            title="ProCustomer Subscribers"
            subtitle="Enroll, renew, shift plans, or cancel active customer VIP memberships."
        >
            <Head title="ProCustomer Subscribers" />
            <SubscribersContent {...props} />
        </AdminShell>
    );
}
