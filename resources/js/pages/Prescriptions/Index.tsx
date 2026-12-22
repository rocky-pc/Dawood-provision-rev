import { Head, Link, router } from '@inertiajs/react';
import { Download, Eye, FileImage, Pill, Store as StoreIcon } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type RxStatusTab = 'all' | 'pending' | 'assigned' | 'quoted' | 'accepted' | 'ordered' | 'cancelled';

interface RxRequestRow {
    id: number;
    order_type?: string | null;
    status: string;
    images?: string[] | string | null;
    images_full_url?: string[];
    instructions?: string | null;
    offers_count?: number;
    created_at?: string | null;
    assigned_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    user?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    zone?: { id: number; name: string } | null;
    assigned_store?: { id: number; name: string } | null;
    assignedStore?: { id: number; name: string } | null;
}

interface PrescriptionsIndexProps {
    requests: Paginated<RxRequestRow> | RxRequestRow[];
    zones?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        status?: string;
        zone_id?: string | number | null;
        order_type?: string | null;
    };
}

const TABS: Array<{ key: RxStatusTab; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'assigned', label: 'Assigned' },
    { key: 'quoted', label: 'Quoted' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'ordered', label: 'Ordered' },
    { key: 'cancelled', label: 'Cancelled' },
];

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function resolveImages(row: RxRequestRow): string[] {
    if (Array.isArray(row.images_full_url) && row.images_full_url.length > 0) {
        return row.images_full_url;
    }
    const raw = row.images;
    if (!raw) return [];
    const arr = Array.isArray(raw)
        ? raw
        : (() => {
              try {
                  return JSON.parse(raw) as unknown[];
              } catch {
                  return [];
              }
          })();
    return arr
        .filter((x): x is string => typeof x === 'string' && x.length > 0)
        .map((img) => (img.startsWith('http') ? img : `/storage/prescription/${img}`));
}

function PrescriptionsIndexContent({ requests, zones = [], filters }: PrescriptionsIndexProps) {
    const activeTab = (TABS.some((t) => t.key === filters?.status) ? filters?.status : 'all') as RxStatusTab;
    const rows = unwrapRows(requests);
    const pagination = !Array.isArray(requests) ? requests : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneId, setZoneId] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [orderType, setOrderType] = useState(filters?.order_type ?? '');

    const applyFilter = (next: { status?: RxStatusTab; search?: string; zone_id?: string; order_type?: string; page?: number }) => {
        const nextStatus = next.status ?? activeTab;
        router.get(
            '/admin/prescription-request',
            {
                status: nextStatus !== 'all' ? nextStatus : undefined,
                search: (next.search ?? search) || undefined,
                zone_id: (next.zone_id ?? zoneId) || undefined,
                order_type: (next.order_type ?? orderType) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<RxRequestRow>[] = [
        {
            id: 'id',
            header: 'Rx Request',
            accessor: (r) => (
                <div>
                    <Link
                        href={`/admin/prescription-request/show/${r.id}`}
                        className="font-mono font-semibold text-teal-700 hover:underline"
                    >
                        #RX-{r.id}
                    </Link>
                    <p className="text-[11px] text-slate-500">{formatDateTime(r.created_at)}</p>
                </div>
            ),
        },
        {
            id: 'patient',
            header: 'Customer / Patient',
            accessor: (r) => {
                const person = r.customer ?? r.user;
                return (
                    <div className="text-xs">
                        <p className="font-semibold text-slate-900">
                            {person ? `${person.f_name ?? ''} ${person.l_name ?? ''}` : 'Customer'}
                        </p>
                        <p className="text-slate-500">{person?.phone ?? '—'}</p>
                    </div>
                );
            },
        },
        {
            id: 'attachments',
            header: 'Rx Files',
            accessor: (r) => {
                const imgs = resolveImages(r);
                return (
                    <div className="flex items-center gap-2">
                        {imgs[0] ? (
                            <img
                                src={imgs[0]}
                                alt={`Rx ${r.id}`}
                                className="h-9 w-9 rounded-lg object-cover border border-slate-200"
                            />
                        ) : (
                            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                <FileImage className="h-4 w-4" />
                            </div>
                        )}
                        <span className="text-xs font-medium text-slate-600">{imgs.length} file(s)</span>
                    </div>
                );
            },
        },
        {
            id: 'zone',
            header: 'Zone & Type',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{r.zone?.name ?? '—'}</p>
                    <p className="capitalize text-slate-500">{(r.order_type ?? 'delivery').replace(/_/g, ' ')}</p>
                </div>
            ),
        },
        {
            id: 'pharmacy',
            header: 'Pharmacy & Offers',
            accessor: (r) => {
                const store = r.assigned_store ?? r.assignedStore;
                return (
                    <div className="text-xs">
                        {store ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-800">
                                <StoreIcon className="h-3.5 w-3.5 text-teal-700" />
                                {store.name}
                            </span>
                        ) : (
                            <span className="text-slate-400">Unassigned</span>
                        )}
                        {typeof r.offers_count === 'number' && (
                            <p className="text-[11px] text-slate-500">{r.offers_count} offer(s)</p>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => <StatusBadge status={r.status} />,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <Link
                    href={`/admin/prescription-request/show/${r.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                    <Eye className="h-3.5 w-3.5" />
                    Review
                </Link>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Status Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
                {TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => applyFilter({ status: tab.key, page: 1 })}
                            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors ${
                                active
                                    ? 'bg-teal-700 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search Rx #, patient name or phone...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilter({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        {zones.length > 0 && (
                            <select
                                value={zoneId}
                                onChange={(e) => {
                                    setZoneId(e.target.value);
                                    applyFilter({ zone_id: e.target.value, page: 1 });
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                            >
                                <option value="">All Zones</option>
                                {zones.map((z) => (
                                    <option key={z.id} value={z.id}>
                                        {z.name}
                                    </option>
                                ))}
                            </select>
                        )}
                        <select
                            value={orderType}
                            onChange={(e) => {
                                setOrderType(e.target.value);
                                applyFilter({ order_type: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                            <option value="">All Order Types</option>
                            <option value="delivery">Delivery</option>
                            <option value="take_away">Take Away</option>
                        </select>
                        <a
                            href="/admin/prescription-request/export/csv"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            CSV
                        </a>
                        <a
                            href="/admin/prescription-request/export/excel"
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Excel
                        </a>
                    </div>
                }
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (page) => applyFilter({ page }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Pill className="h-8 w-8" />,
                    title: 'No prescription requests found',
                    description: 'Uploaded customer prescriptions waiting for pharmacy assignment or quote appear here.',
                }}
            />
        </div>
    );
}

export default function Index(props: PrescriptionsIndexProps) {
    return (
        <AdminShell
            title="Prescription Requests"
            subtitle="Review customer Rx uploads, assign eligible pharmacies, and monitor quote offers."
        >
            <Head title="Prescription Requests" />
            <PrescriptionsIndexContent {...props} />
        </AdminShell>
    );
}
