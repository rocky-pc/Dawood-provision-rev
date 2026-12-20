import { Head, Link, router } from '@inertiajs/react';
import { CheckCircle2, Clock, Eye, Store as StoreIcon, XCircle } from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface StoreRequestRow {
    id: number;
    name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    approval_status: 'pending' | 'denied' | string;
    rejection_note?: string | null;
    store_business_model?: string | null;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string } | null;
    vendor?: { id: number; f_name?: string | null; l_name?: string | null; approval_status?: string } | null;
}

interface StoreRequestsProps {
    stores: Paginated<StoreRequestRow>;
    tab?: 'all' | 'pending' | 'denied';
    filters?: {
        search?: string;
        tab?: 'all' | 'pending' | 'denied';
    };
}

function RequestsContent({ stores, tab: initialTab = 'all', filters }: StoreRequestsProps) {
    const [tab, setTab] = useState<'all' | 'pending' | 'denied'>(filters?.tab ?? initialTab);
    const [search, setSearch] = useState(filters?.search ?? '');
    const [approveTarget, setApproveTarget] = useState<StoreRequestRow | null>(null);
    const [rejectTarget, setRejectTarget] = useState<StoreRequestRow | null>(null);

    const applyFilters = (next: { tab?: 'all' | 'pending' | 'denied'; search?: string; page?: number }) => {
        const targetTab = next.tab ?? tab;
        router.get(
            '/admin/store/pending-requests',
            {
                search: (next.search ?? search) || undefined,
                tab: targetTab,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<StoreRequestRow>[] = [
        {
            id: 'store',
            header: 'Store Details',
            accessor: (s) => (
                <div>
                    <Link href={`/admin/store/view/${s.id}`} className="font-semibold text-slate-900 hover:text-teal-700">
                        {s.name}
                    </Link>
                    <p className="text-xs text-slate-500">
                        {s.phone} · {s.email ?? '—'}
                    </p>
                    {s.address && <p className="text-[11px] text-slate-400 truncate max-w-xs">{s.address}</p>}
                </div>
            ),
        },
        {
            id: 'owner',
            header: 'Vendor Owner',
            accessor: (s) =>
                s.vendor ? (
                    <div className="text-xs">
                        <Link
                            href={`/admin/users/vendor/view/${s.vendor.id}`}
                            className="font-medium text-teal-700 hover:underline"
                        >
                            {s.vendor.f_name} {s.vendor.l_name ?? ''}
                        </Link>
                        <div className="mt-0.5">
                            <StatusBadge status={s.vendor.approval_status ?? 'pending'} />
                        </div>
                    </div>
                ) : (
                    '—'
                ),
        },
        {
            id: 'zone_module',
            header: 'Zone & Module',
            accessor: (s) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{s.zone?.name ?? '—'}</p>
                    <p className="text-slate-500">{s.module?.module_name ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (s) => (
                <div>
                    <StatusBadge status={s.approval_status} />
                    {s.rejection_note && (
                        <p className="mt-1 max-w-xs truncate text-xs text-rose-600" title={s.rejection_note}>
                            {s.rejection_note}
                        </p>
                    )}
                </div>
            ),
        },
        {
            id: 'created_at',
            header: 'Submitted',
            accessor: (s) => <span className="text-xs text-slate-500">{formatDateTime(s.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Review',
            align: 'right',
            accessor: (s) => (
                <div className="inline-flex items-center gap-1.5">
                    <Link
                        href={`/admin/store/edit/${s.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Review & edit store"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setApproveTarget(s)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                    </button>
                    {s.approval_status !== 'denied' && (
                        <button
                            type="button"
                            onClick={() => setRejectTarget(s)}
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

    return (
        <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                {(
                    [
                        { key: 'all', label: 'All Open Requests', icon: <StoreIcon className="h-3.5 w-3.5" /> },
                        { key: 'pending', label: 'Pending', icon: <Clock className="h-3.5 w-3.5" /> },
                        { key: 'denied', label: 'Denied', icon: <XCircle className="h-3.5 w-3.5" /> },
                    ] as const
                ).map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => {
                            setTab(t.key);
                            applyFilters({ tab: t.key, page: 1 });
                        }}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                            tab === t.key
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                    >
                        {t.icon}
                        {t.label}
                    </button>
                ))}
            </div>

            <DataTable
                columns={columns}
                data={stores.data}
                search={{
                    value: search,
                    placeholder: 'Search store name, phone, email...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                pagination={{
                    currentPage: stores.current_page,
                    perPage: stores.per_page,
                    total: stores.total,
                    lastPage: stores.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <StoreIcon className="h-8 w-8" />,
                    title: 'No store requests found',
                    description: 'New merchant store applications will appear here for approval.',
                }}
            />

            <ConfirmModal
                open={approveTarget !== null}
                onOpenChange={(o) => !o && setApproveTarget(null)}
                title="Approve Store Application"
                description={`Approve "${approveTarget?.name ?? ''}"? The store will become eligible to go live immediately.`}
                confirmLabel="Approve Store"
                tone="primary"
                onConfirm={async () => {
                    if (!approveTarget) return;
                    router.post(`/admin/store/application/${approveTarget.id}/1`);
                }}
            />

            <ConfirmModal
                open={rejectTarget !== null}
                onOpenChange={(o) => !o && setRejectTarget(null)}
                title="Reject Store Application"
                description={`Enter the rejection reason for "${rejectTarget?.name ?? ''}".`}
                confirmLabel="Reject Application"
                tone="danger"
                requireReason
                reasonLabel="Rejection Reason"
                onConfirm={async (reason) => {
                    if (!rejectTarget) return;
                    router.post(`/admin/store/application/${rejectTarget.id}/0`, {
                        rejection_note: reason,
                    });
                }}
            />
        </div>
    );
}

export default function Requests(props: StoreRequestsProps) {
    return (
        <AdminShell
            title="Store Onboarding Requests"
            subtitle="Review pending and denied store applications across Singapore zones."
        >
            <Head title="Store Requests" />
            <RequestsContent {...props} />
        </AdminShell>
    );
}
