import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Banknote,
    CheckCircle2,
    CreditCard,
    Plus,
    ShoppingBag,
    Store as StoreIcon,
    Wallet,
    XCircle,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

type TabKey = 'stores' | 'requests' | 'settings' | 'transactions';
type TxSubTab = 'cash' | 'digital' | 'withdraw';

interface StoreSummaryRow {
    id: number;
    name: string;
    phone?: string | null;
    email?: string | null;
    status: boolean;
    approval_status: string;
    rejection_note?: string | null;
    order_count?: number;
    orders_count?: number;
    store_business_model?: string | null;
    comission?: number | null;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string; module_type: string } | null;
}

interface ScheduleSlotRow {
    id: number;
    day: number;
    opening_time: string;
    closing_time: string;
}

interface TransactionRow {
    id: number;
    order_id?: number | null;
    amount?: number | null;
    order_amount?: number | null;
    admin_commission?: number | null;
    store_amount?: number | null;
    received_by?: string | null;
    status?: string | number | null;
    approved?: number | null;
    transaction_note?: string | null;
    created_at?: string | null;
}

interface VendorDetail {
    id: number;
    f_name: string;
    l_name?: string | null;
    phone: string;
    email: string;
    status: boolean;
    approval_status: string;
    address?: string | null;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
    wallet?: {
        total_earning?: number;
        total_withdrawn?: number;
        pending_withdraw?: number;
        collected_cash?: number;
    } | null;
    config?: Record<string, boolean | number | string | null> | null;
    withdraw_requests?: TransactionRow[];
}

interface VendorShowProps {
    vendor: VendorDetail;
    overview?: {
        total_stores?: number;
        active_stores?: number;
        pending_stores?: number;
        total_orders?: number;
        total_earning?: number;
        withdrawable_balance?: number;
    };
    stores?: Paginated<StoreSummaryRow> | StoreSummaryRow[];
    schedules?: ScheduleSlotRow[];
    transactions?: Paginated<TransactionRow> | TransactionRow[];
    zones?: Array<{ id: number; name: string }>;
    modules?: ModuleSummary[];
    tab?: TabKey;
}

const DAYS_OF_WEEK = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function VendorShowContent({
    vendor,
    overview,
    stores,
    schedules = [],
    transactions,
    zones = [],
    tab = 'stores',
}: VendorShowProps) {
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<TabKey>(tab);
    const [txSubTab, setTxSubTab] = useState<TxSubTab>('digital');
    const [approveStoreTarget, setApproveStoreTarget] = useState<StoreSummaryRow | null>(null);
    const [denyStoreTarget, setDenyStoreTarget] = useState<StoreSummaryRow | null>(null);

    const allStoreRows = unwrapRows(stores);
    const requestRows = allStoreRows.filter((s) => s.approval_status !== 'approved');
    const approvedStoreRows = allStoreRows.filter((s) => s.approval_status === 'approved');
    const txRows = unwrapRows(transactions);
    const withdrawRows = vendor.withdraw_requests ?? [];

    const profileForm = useForm({
        f_name: vendor.f_name,
        l_name: vendor.l_name ?? '',
        phone: vendor.phone,
        email: vendor.email,
        zone_id: vendor.zone?.id ? String(vendor.zone.id) : '',
        address: vendor.address ?? '',
    });

    const handleTabSwitch = (nextTab: TabKey) => {
        setActiveTab(nextTab);
        router.get(
            `/admin/users/vendor/view/${vendor.id}`,
            { tab: nextTab },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const submitProfile = (e: FormEvent) => {
        e.preventDefault();
        profileForm.post(`/admin/users/vendor/update/${vendor.id}`, {
            preserveScroll: true,
            onSuccess: () => toast.success('Vendor settings saved'),
        });
    };

    const storeColumns: ColumnDef<StoreSummaryRow>[] = [
        {
            id: 'name',
            header: 'Store Name',
            accessor: (s) => (
                <div>
                    <Link href={`/admin/store/view/${s.id}`} className="font-semibold text-slate-900 hover:text-teal-700">
                        {s.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                        {s.phone ?? '—'} · {s.email ?? '—'}
                    </p>
                </div>
            ),
        },
        {
            id: 'module_zone',
            header: 'Module & Zone',
            accessor: (s) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{s.module?.module_name ?? '—'}</p>
                    <p className="text-slate-500">{s.zone?.name ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'model',
            header: 'Business Plan',
            accessor: (s) => (
                <span className="text-xs capitalize text-slate-700">
                    {s.store_business_model ?? 'commission'}
                    {s.comission !== null && s.comission !== undefined ? ` (${s.comission}%)` : ''}
                </span>
            ),
        },
        {
            id: 'orders',
            header: 'Orders',
            align: 'center',
            accessor: (s) => <span className="tabular-nums font-semibold">{s.orders_count ?? s.order_count ?? 0}</span>,
        },
        {
            id: 'status',
            header: 'Active',
            accessor: (s) => (
                <StatusToggle
                    checked={Boolean(s.status)}
                    label={`Toggle status for ${s.name}`}
                    onToggle={async (next) => {
                        try {
                            await axios.post(`/admin/store/status/${s.id}`, { status: next ? 1 : 0 });
                            toast.success('Store updated', `${s.name} is now ${next ? 'Active' : 'Paused'}.`);
                            router.reload();
                        } catch (err) {
                            throw new Error(extractAxiosError(err, 'Unable to update store status.'));
                        }
                    }}
                />
            ),
        },
        {
            id: 'actions',
            header: 'Manage',
            align: 'right',
            accessor: (s) => (
                <Link
                    href={`/admin/store/view/${s.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                    Open 360
                </Link>
            ),
        },
    ];

    const requestColumns: ColumnDef<StoreSummaryRow>[] = [
        storeColumns[0],
        storeColumns[1],
        {
            id: 'approval',
            header: 'Status',
            accessor: (s) => (
                <div>
                    <StatusBadge status={s.approval_status} />
                    {s.rejection_note && <p className="mt-1 text-xs text-rose-600">{s.rejection_note}</p>}
                </div>
            ),
        },
        {
            id: 'created_at',
            header: 'Requested At',
            accessor: (s) => <span className="text-xs text-slate-500">{formatDateTime(s.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Decision',
            align: 'right',
            accessor: (s) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setApproveStoreTarget(s)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                    </button>
                    {s.approval_status !== 'denied' && (
                        <button
                            type="button"
                            onClick={() => setDenyStoreTarget(s)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                        >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                        </button>
                    )}
                </div>
            ),
        },
    ];

    const txColumns: ColumnDef<TransactionRow>[] = [
        { id: 'id', header: 'Ref #', accessor: (t) => <span className="font-mono text-xs">#{t.id}</span> },
        {
            id: 'order_id',
            header: 'Order',
            accessor: (t) =>
                t.order_id ? (
                    <Link href={`/admin/order/details/${t.order_id}`} className="font-semibold text-teal-700 hover:underline">
                        #{t.order_id}
                    </Link>
                ) : (
                    'Wallet / Payout'
                ),
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (t) => (
                <span className="tabular-nums font-semibold">
                    {formatCurrency(t.amount ?? t.store_amount ?? t.order_amount ?? 0)}
                </span>
            ),
        },
        {
            id: 'method',
            header: 'Channel / Note',
            accessor: (t) => (
                <span className="text-xs text-slate-600">{t.received_by ?? t.transaction_note ?? '—'}</span>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (t) => {
                const label =
                    t.approved === 1 || t.status === 'approved' || t.status === 'completed'
                        ? 'approved'
                        : t.approved === 2 || t.status === 'denied'
                          ? 'denied'
                          : String(t.status ?? 'completed');
                return <StatusBadge status={label} />;
            },
        },
        {
            id: 'created_at',
            header: 'Date',
            accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.created_at)}</span>,
        },
    ];

    const totalEarning = overview?.total_earning ?? vendor.wallet?.total_earning ?? 0;
    const withdrawable =
        overview?.withdrawable_balance ??
        Math.max(
            0,
            totalEarning - (vendor.wallet?.total_withdrawn ?? 0) - (vendor.wallet?.pending_withdraw ?? 0),
        );

    const displayedTransactions = txSubTab === 'withdraw' ? withdrawRows : txRows;

    return (
        <div className="space-y-5">
            {/* Vendor Summary Banner */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-lg font-bold text-white">
                        {(vendor.f_name?.[0] ?? 'V').toUpperCase()}
                        {(vendor.l_name?.[0] ?? '').toUpperCase()}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900">
                                {vendor.f_name} {vendor.l_name ?? ''}
                            </h2>
                            <StatusBadge status={vendor.approval_status} />
                            <StatusBadge
                                status={vendor.status ? 'online' : 'offline'}
                                label={vendor.status ? 'Account Active' : 'Suspended'}
                            />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                            {vendor.phone} · {vendor.email} · Zone: {vendor.zone?.name ?? 'All Zones'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <span className="text-xs font-medium text-slate-700">Account Active:</span>
                        <StatusToggle
                            checked={Boolean(vendor.status)}
                            label={`Toggle vendor status for ${vendor.f_name}`}
                            onToggle={async (next) => {
                                try {
                                    await axios.post(`/admin/users/vendor/status/${vendor.id}`, {
                                        status: next ? 1 : 0,
                                    });
                                    toast.success('Updated', `${vendor.f_name} is now ${next ? 'Active' : 'Suspended'}.`);
                                    router.reload();
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update status.'));
                                }
                            }}
                        />
                    </div>
                    <Link
                        href={`/admin/store/add?vendor_id=${vendor.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Add Store
                    </Link>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Owned Stores</span>
                        <StoreIcon className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {overview?.total_stores ?? approvedStoreRows.length}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{requestRows.length} pending/denied requests</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Orders</span>
                        <ShoppingBag className="h-4 w-4 text-sky-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{overview?.total_orders ?? 0}</p>
                    <p className="mt-1 text-xs text-slate-500">Across all vendor stores</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Wallet Earnings</span>
                        <Wallet className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{formatCurrency(totalEarning)}</p>
                    <p className="mt-1 text-xs text-slate-500">
                        Withdrawn: {formatCurrency(vendor.wallet?.total_withdrawn ?? 0)}
                    </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Withdrawable Balance</span>
                        <Banknote className="h-4 w-4 text-amber-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{formatCurrency(withdrawable)}</p>
                    <p className="mt-1 text-xs text-slate-500">
                        Pending: {formatCurrency(vendor.wallet?.pending_withdraw ?? 0)}
                    </p>
                </div>
            </div>

            {/* 4 Primary Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
                {(
                    [
                        { key: 'stores', label: `Stores (${approvedStoreRows.length})` },
                        { key: 'requests', label: `Requests (${requestRows.length})` },
                        { key: 'settings', label: 'Settings' },
                        { key: 'transactions', label: 'Transactions' },
                    ] as const
                ).map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => handleTabSwitch(t.key)}
                        className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            activeTab === t.key
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {activeTab === 'stores' && (
                <DataTable
                    columns={storeColumns}
                    data={approvedStoreRows}
                    emptyState={{
                        icon: <StoreIcon className="h-8 w-8" />,
                        title: 'No approved stores yet',
                        description: 'Add a store or approve a store request from the Requests tab.',
                    }}
                />
            )}

            {activeTab === 'requests' && (
                <DataTable
                    columns={requestColumns}
                    data={requestRows}
                    emptyState={{
                        icon: <StoreIcon className="h-8 w-8" />,
                        title: 'No pending or denied store requests',
                        description: 'All stores submitted by this vendor have been processed.',
                    }}
                />
            )}

            {activeTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <form onSubmit={submitProfile}>
                        <FormSection title="Vendor Account Profile" columns={2}>
                            <FormField name="f_name" label="First Name" required error={profileForm.errors.f_name}>
                                <input
                                    id="f_name"
                                    type="text"
                                    required
                                    value={profileForm.data.f_name}
                                    onChange={(e) => profileForm.setData('f_name', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="l_name" label="Last Name" error={profileForm.errors.l_name}>
                                <input
                                    id="l_name"
                                    type="text"
                                    value={profileForm.data.l_name}
                                    onChange={(e) => profileForm.setData('l_name', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="phone" label="Phone" required error={profileForm.errors.phone}>
                                <input
                                    id="phone"
                                    type="text"
                                    required
                                    value={profileForm.data.phone}
                                    onChange={(e) => profileForm.setData('phone', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="email" label="Email" required error={profileForm.errors.email}>
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={profileForm.data.email}
                                    onChange={(e) => profileForm.setData('email', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="zone_id" label="Primary Zone">
                                <select
                                    id="zone_id"
                                    value={profileForm.data.zone_id}
                                    onChange={(e) => profileForm.setData('zone_id', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    <option value="">All Zones</option>
                                    {zones.map((z) => (
                                        <option key={z.id} value={z.id}>
                                            {z.name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                            <FormField name="address" label="Address">
                                <input
                                    id="address"
                                    type="text"
                                    value={profileForm.data.address}
                                    onChange={(e) => profileForm.setData('address', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <div className="md:col-span-2 flex justify-end pt-2">
                                <button
                                    type="submit"
                                    disabled={profileForm.processing}
                                    className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                                >
                                    {profileForm.processing ? 'Saving...' : 'Update Vendor Details'}
                                </button>
                            </div>
                        </FormSection>
                    </form>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                            Common Vendor Schedule ({schedules.length})
                        </h3>
                        {schedules.length === 0 ? (
                            <p className="py-6 text-center text-xs text-slate-500">
                                No common vendor opening slots configured.
                            </p>
                        ) : (
                            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                                {schedules.map((slot) => (
                                    <div key={slot.id} className="flex items-center justify-between px-3 py-2 text-xs">
                                        <span className="font-medium text-slate-800">
                                            {DAYS_OF_WEEK[slot.day] ?? `Day ${slot.day}`}
                                        </span>
                                        <span className="tabular-nums text-slate-600">
                                            {slot.opening_time} – {slot.closing_time}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {activeTab === 'transactions' && (
                <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                        {(
                            [
                                { key: 'digital', label: `Order Ledger (${txRows.length})` },
                                { key: 'withdraw', label: `Withdrawals (${withdrawRows.length})` },
                            ] as const
                        ).map((sub) => (
                            <button
                                key={sub.key}
                                type="button"
                                onClick={() => setTxSubTab(sub.key)}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                    txSubTab === sub.key
                                        ? 'bg-slate-900 text-white'
                                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                                }`}
                            >
                                <CreditCard className="h-3.5 w-3.5" />
                                {sub.label}
                            </button>
                        ))}
                    </div>

                    <DataTable
                        columns={txColumns}
                        data={displayedTransactions}
                        emptyState={{
                            icon: <Wallet className="h-8 w-8" />,
                            title: 'No transactions in this ledger',
                            description: 'Completed order settlements and withdrawal records will appear here.',
                        }}
                    />
                </div>
            )}

            <ConfirmModal
                open={approveStoreTarget !== null}
                onOpenChange={(o) => !o && setApproveStoreTarget(null)}
                title="Approve Store Request"
                description={`Approve "${approveStoreTarget?.name ?? ''}" for ${vendor.f_name}?`}
                confirmLabel="Approve Store"
                tone="primary"
                onConfirm={async () => {
                    if (!approveStoreTarget) return;
                    router.post(`/admin/store/application/${approveStoreTarget.id}/1`);
                }}
            />

            <ConfirmModal
                open={denyStoreTarget !== null}
                onOpenChange={(o) => !o && setDenyStoreTarget(null)}
                title="Reject Store Request"
                description={`Specify why "${denyStoreTarget?.name ?? ''}" is rejected.`}
                confirmLabel="Reject Store"
                tone="danger"
                requireReason
                reasonLabel="Rejection Note"
                onConfirm={async (reason) => {
                    if (!denyStoreTarget) return;
                    router.post(`/admin/store/application/${denyStoreTarget.id}/0`, {
                        rejection_note: reason,
                    });
                }}
            />
        </div>
    );
}

export default function Show(props: VendorShowProps) {
    return (
        <AdminShell
            title={`${props.vendor.f_name} ${props.vendor.l_name ?? ''} — Vendor 360`}
            subtitle="Inspect vendor-owned stores, approve store requests, configure vendor settings, and audit ledger transactions."
            actions={
                <Link
                    href="/admin/users/vendor/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Vendors
                </Link>
            }
        >
            <Head title={`${props.vendor.f_name} - Vendor 360`} />
            <VendorShowContent {...props} />
        </AdminShell>
    );
}
