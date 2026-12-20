import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { CheckCircle2, ClipboardCheck, XCircle } from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface ApplicationRow {
    id: number;
    f_name: string;
    l_name?: string | null;
    email: string;
    phone: string;
    identity_type?: string | null;
    identity_number?: string | null;
    application_status: 'pending' | 'denied' | 'approved';
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
    vehicle?: { id: number; type: string } | null;
}

interface ApplicationsProps {
    applications?: Paginated<ApplicationRow>;
    deliveryMen?: Paginated<ApplicationRow>;
    zones: Array<{ id: number; name: string }>;
    tab?: 'pending' | 'denied';
    filters?: {
        search?: string;
        zone_id?: string | number | null;
    };
}

const EMPTY_APP_PAGE: Paginated<ApplicationRow> = {
    data: [],
    current_page: 1,
    last_page: 1,
    per_page: 20,
    total: 0,
};

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function ApplicationsContent({ applications, deliveryMen, zones, tab = 'pending', filters }: ApplicationsProps) {
    const appList = applications ?? deliveryMen ?? EMPTY_APP_PAGE;
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [approveTarget, setApproveTarget] = useState<ApplicationRow | null>(null);
    const [rejectTarget, setRejectTarget] = useState<ApplicationRow | null>(null);

    const switchTab = (nextTab: 'pending' | 'denied') => {
        const basePath = nextTab === 'denied' ? '/admin/users/delivery-man/deny' : '/admin/users/delivery-man/new';
        router.get(
            basePath,
            { search: search || undefined, zone_id: zoneFilter || undefined },
            { preserveState: true },
        );
    };

    const currentBase = tab === 'denied' ? '/admin/users/delivery-man/deny' : '/admin/users/delivery-man/new';

    const handleReview = async (id: number, status: 'approved' | 'denied', reason?: string) => {
        try {
            await axios.post(`/admin/users/delivery-man/update-application/${id}/${status}`, {
                status,
                reason: reason ?? null,
            });
            toast.success(
                status === 'approved' ? 'Application approved' : 'Application rejected',
                status === 'approved'
                    ? 'Rider has been added to the active fleet.'
                    : 'Applicant has been moved to Denied applications.',
            );
            router.reload();
        } catch (err) {
            toast.error('Action failed', extractAxiosError(err, 'Unable to update application status.'));
        }
    };

    const columns: ColumnDef<ApplicationRow>[] = [
        {
            id: 'applicant',
            header: 'Applicant',
            accessor: (r) => (
                <div>
                    <p className="font-semibold text-slate-900">
                        {r.f_name} {r.l_name ?? ''}
                    </p>
                    <p className="text-xs text-slate-500">
                        {r.phone} · {r.email}
                    </p>
                </div>
            ),
        },
        {
            id: 'zone_vehicle',
            header: 'Zone & Vehicle',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{r.zone?.name ?? '—'}</p>
                    <p className="text-slate-500">{r.vehicle?.type ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'identity',
            header: 'Identity',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="uppercase font-medium text-slate-700">{r.identity_type ?? 'N/A'}</p>
                    <p className="font-mono text-slate-500">{r.identity_number ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'applied_at',
            header: 'Submitted',
            accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => <StatusBadge status={r.application_status} />,
        },
        {
            id: 'actions',
            header: 'Review',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => setApproveTarget(r)}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Approve
                    </button>
                    {r.application_status !== 'denied' && (
                        <button
                            type="button"
                            onClick={() => setRejectTarget(r)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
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
            <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                <button
                    type="button"
                    onClick={() => switchTab('pending')}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        tab === 'pending'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                    }`}
                >
                    Pending Applications
                </button>
                <button
                    type="button"
                    onClick={() => switchTab('denied')}
                    className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        tab === 'denied'
                            ? 'bg-teal-700 text-white'
                            : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
                    }`}
                >
                    Denied Applications
                </button>
            </div>

            <DataTable
                columns={columns}
                data={appList.data}
                search={{
                    value: search,
                    placeholder: 'Search applicant name, phone, email...',
                    onChange: (val) => {
                        setSearch(val);
                        router.get(
                            currentBase,
                            { search: val, zone_id: zoneFilter || undefined },
                            { preserveState: true, replace: true },
                        );
                    },
                }}
                toolbarSlot={
                    <select
                        value={zoneFilter}
                        onChange={(e) => {
                            const next = e.target.value;
                            setZoneFilter(next);
                            router.get(
                                currentBase,
                                { search, zone_id: next || undefined },
                                { preserveState: true, replace: true },
                            );
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">All Zones</option>
                        {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                                {z.name}
                            </option>
                        ))}
                    </select>
                }
                pagination={{
                    currentPage: appList.current_page,
                    perPage: appList.per_page,
                    total: appList.total,
                    lastPage: appList.last_page,
                    onPageChange: (p) =>
                        router.get(
                            currentBase,
                            { page: p, search, zone_id: zoneFilter || undefined },
                            { preserveState: true },
                        ),
                }}
                emptyState={{
                    icon: <ClipboardCheck className="h-8 w-8" />,
                    title: tab === 'denied' ? 'No denied applications' : 'No pending applications',
                    description: 'New deliveryman onboarding requests will appear here for review.',
                }}
            />

            <ConfirmModal
                open={approveTarget !== null}
                onOpenChange={(o) => !o && setApproveTarget(null)}
                title="Approve Deliveryman Application"
                description={
                    approveTarget
                        ? `Approve ${approveTarget.f_name} ${approveTarget.l_name ?? ''} and activate them for panel assignment?`
                        : ''
                }
                confirmLabel="Approve Rider"
                tone="primary"
                onConfirm={async () => {
                    if (approveTarget) {
                        await handleReview(approveTarget.id, 'approved');
                    }
                }}
            />

            <ConfirmModal
                open={rejectTarget !== null}
                onOpenChange={(o) => !o && setRejectTarget(null)}
                title="Reject Deliveryman Application"
                description={
                    rejectTarget
                        ? `Provide a rejection reason for ${rejectTarget.f_name} ${rejectTarget.l_name ?? ''}.`
                        : ''
                }
                confirmLabel="Reject Application"
                tone="danger"
                requireReason={true}
                reasonLabel="Rejection Reason"
                onConfirm={async (reason) => {
                    if (rejectTarget) {
                        await handleReview(rejectTarget.id, 'denied', reason);
                    }
                }}
            />
        </div>
    );
}

export default function Applications(props: ApplicationsProps) {
    return (
        <AdminShell
            title="Deliveryman Applications"
            subtitle="Review pending and denied rider onboarding requests."
        >
            <Head title="DM Applications" />
            <ApplicationsContent {...props} />
        </AdminShell>
    );
}
