import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    FileCheck2,
    Lock,
    Pill,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface PharmacyRequestRow {
    id: number;
    name: string;
    price: number;
    image_full_url?: string | null;
    updated_at?: string | null;
    sold_outside_zone?: boolean;
    soldOutsideZone?: boolean;
    category?: { id: number; name: string } | null;
    generic?: Array<{ id: number; generic_name: string }>;
    pharmacy_item_details?: {
        strength?: string | null;
        manufacturer?: string | null;
        is_prescription_required?: boolean;
        is_rejected?: boolean;
        note?: string | null;
        medicine_form?: { id: number; name: string } | null;
    } | null;
    pharmacyItemDetails?: {
        strength?: string | null;
        manufacturer?: string | null;
        is_prescription_required?: boolean;
        is_rejected?: boolean;
        note?: string | null;
        medicine_form?: { id: number; name: string } | null;
    } | null;
    requester_pharmacy_store_item?: {
        store?: { id: number; name: string; zone?: { id: number; name: string } | null } | null;
    } | null;
}

interface PharmacyApprovalsProps {
    requests?: Paginated<PharmacyRequestRow> | PharmacyRequestRow[];
    items?: Paginated<PharmacyRequestRow> | PharmacyRequestRow[];
    approval?: 'pending' | 'rejected' | string;
    soldOutsideZone?: boolean;
    filters?: {
        search?: string;
        approval?: string;
    };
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

function PharmacyApprovalsContent({
    requests,
    items,
    approval: initialApproval = 'pending',
    soldOutsideZone: pageSoldOutsideZone = false,
    filters,
}: PharmacyApprovalsProps) {
    const toast = useToast();
    const source = requests ?? items;
    const rows = unwrapRows(source ?? []);
    const pagination = source && !Array.isArray(source) ? source : null;

    const [approvalTab, setApprovalTab] = useState<'pending' | 'rejected'>(
        (filters?.approval ?? initialApproval) === 'rejected' ? 'rejected' : 'pending',
    );
    const [search, setSearch] = useState(filters?.search ?? '');
    const [approveTarget, setApproveTarget] = useState<PharmacyRequestRow | null>(null);
    const [denyTarget, setDenyTarget] = useState<PharmacyRequestRow | null>(null);

    const anyLocked = pageSoldOutsideZone || rows.some((r) => Boolean(r.sold_outside_zone ?? r.soldOutsideZone));

    const applyFilters = (next: { approval?: 'pending' | 'rejected'; search?: string; page?: number }) => {
        router.get(
            '/admin/pharmacy-item/requests',
            {
                approval: next.approval ?? approvalTab,
                search: (next.search ?? search) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<PharmacyRequestRow>[] = [
        {
            id: 'item',
            header: 'Medicine Submission',
            accessor: (m) => {
                const locked = Boolean(pageSoldOutsideZone || m.sold_outside_zone || m.soldOutsideZone);
                const details = m.pharmacy_item_details ?? m.pharmacyItemDetails;
                return (
                    <div className="flex items-center gap-3">
                        {m.image_full_url ? (
                            <img src={m.image_full_url} alt={m.name} className="h-10 w-10 rounded-lg object-cover border border-slate-200" />
                        ) : (
                            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
                                <Pill className="h-4 w-4" />
                            </div>
                        )}
                        <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-semibold text-slate-900">{m.name}</span>
                                {details?.strength && (
                                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700">
                                        {details.strength}
                                    </span>
                                )}
                                {details?.is_prescription_required && (
                                    <span className="inline-flex items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                        <FileCheck2 className="h-3 w-3" /> Rx
                                    </span>
                                )}
                                {locked && (
                                    <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                                        <Lock className="h-3 w-3" /> Sold Outside Zone
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500">
                                Generic: {m.generic?.[0]?.generic_name ?? '—'} ·{' '}
                                {details?.medicine_form?.name ?? m.category?.name ?? '—'}
                            </p>
                        </div>
                    </div>
                );
            },
        },
        {
            id: 'requester',
            header: 'Requested By',
            accessor: (m) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">
                        {m.requester_pharmacy_store_item?.store?.name ?? 'Pharmacy Store'}
                    </p>
                    {m.requester_pharmacy_store_item?.store?.zone && (
                        <p className="text-slate-500">{m.requester_pharmacy_store_item.store.zone.name}</p>
                    )}
                    <p className="text-[11px] text-slate-400">{formatDateTime(m.updated_at)}</p>
                </div>
            ),
        },
        {
            id: 'price',
            header: 'Base Price',
            align: 'right',
            accessor: (m) => <span className="tabular-nums font-semibold">{formatCurrency(m.price)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (m) => {
                const details = m.pharmacy_item_details ?? m.pharmacyItemDetails;
                return (
                    <div>
                        <StatusBadge
                            status={details?.is_rejected ? 'denied' : 'pending'}
                            label={details?.is_rejected ? 'Denied' : 'Pending'}
                        />
                        {details?.note && (
                            <p className="mt-1 text-[11px] text-rose-600 max-w-xs truncate">
                                {details.note}
                            </p>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'actions',
            header: 'In-Place Decision',
            align: 'right',
            accessor: (m) => {
                const locked = Boolean(pageSoldOutsideZone || m.sold_outside_zone || m.soldOutsideZone);
                const details = m.pharmacy_item_details ?? m.pharmacyItemDetails;
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <button
                            type="button"
                            disabled={locked}
                            onClick={() => setApproveTarget(m)}
                            title={locked ? 'Locked: Sold in other zones' : 'Approve in place'}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                        </button>
                        {!details?.is_rejected && (
                            <button
                                type="button"
                                disabled={locked}
                                onClick={() => setDenyTarget(m)}
                                title={locked ? 'Locked: Sold in other zones' : 'Deny request'}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                            >
                                <XCircle className="h-3.5 w-3.5" />
                                Deny
                            </button>
                        )}
                    </div>
                );
            },
        },
    ];

    return (
        <div className="space-y-5">
            {anyLocked && (
                <div
                    role="alert"
                    className="rounded-xl border border-amber-300 bg-amber-50 p-4 flex items-start gap-3 text-amber-950"
                >
                    <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                    <div className="text-xs space-y-1">
                        <p className="font-semibold text-sm">Cross-Zone Lock Warning (`soldOutsideZone`)</p>
                        <p>
                            One or more medicines in this queue are already sold by pharmacies in other Singapore zones.
                            Only a Super Admin with all-zone access can approve, edit, or deny cross-zone master medicines.
                        </p>
                    </div>
                </div>
            )}

            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                <button
                    type="button"
                    onClick={() => {
                        setApprovalTab('pending');
                        applyFilters({ approval: 'pending', page: 1 });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        approvalTab === 'pending'
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <Clock className="h-3.5 w-3.5" />
                    Pending Queue
                </button>
                <button
                    type="button"
                    onClick={() => {
                        setApprovalTab('rejected');
                        applyFilters({ approval: 'rejected', page: 1 });
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
                        approvalTab === 'rejected'
                            ? 'bg-teal-700 text-white'
                            : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    <XCircle className="h-3.5 w-3.5" />
                    Denied Queue
                </button>
            </div>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search submitted medicine...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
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
                    icon: <Pill className="h-8 w-8" />,
                    title: 'No pharmacy approval requests',
                    description: 'In-place medicine requests submitted by pharmacies appear here.',
                }}
            />

            <ConfirmModal
                open={approveTarget !== null}
                onOpenChange={(o) => !o && setApproveTarget(null)}
                title="Approve Medicine In-Place"
                description={`Approve "${approveTarget?.name ?? ''}" and publish it to the shared pharmacy master catalog?`}
                confirmLabel="Approve Medicine"
                tone="primary"
                onConfirm={async () => {
                    if (!approveTarget) return;
                    try {
                        await axios.post(`/admin/pharmacy-item/approve/${approveTarget.id}`);
                        toast.success('Medicine approved in place');
                        router.reload();
                    } catch (err) {
                        toast.error('Approval blocked', extractAxiosError(err, 'Unable to approve medicine.'));
                    }
                }}
            />

            <ConfirmModal
                open={denyTarget !== null}
                onOpenChange={(o) => !o && setDenyTarget(null)}
                title="Deny Medicine Request"
                description={`Provide a clinical or catalog reason for denying "${denyTarget?.name ?? ''}".`}
                confirmLabel="Deny Medicine"
                tone="danger"
                requireReason
                reasonLabel="Rejection Note"
                onConfirm={async (reason) => {
                    if (!denyTarget) return;
                    try {
                        await axios.post(`/admin/pharmacy-item/deny/${denyTarget.id}`, { note: reason });
                        toast.success('Medicine request denied');
                        router.reload();
                    } catch (err) {
                        toast.error('Deny blocked', extractAxiosError(err, 'Unable to deny medicine.'));
                    }
                }}
            />
        </div>
    );
}

export default function Approvals(props: PharmacyApprovalsProps) {
    return (
        <AdminShell
            title="Pharmacy In-Place Approvals"
            subtitle="Review pharmacy medicine requests in place with cross-zone lock protection."
        >
            <Head title="Pharmacy Approvals" />
            <PharmacyApprovalsContent {...props} />
        </AdminShell>
    );
}
