import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    BadgeCheck,
    Download,
    Eye,
    Pencil,
    Plus,
    Star,
    Store as StoreIcon,
    Trash2,
    Upload,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { ModuleSummary, Paginated } from '@/types';

interface StoreRow {
    id: number;
    name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    status: boolean;
    delivery: boolean;
    take_away: boolean;
    schedule_order: boolean;
    featured?: boolean;
    verified_seller?: boolean;
    rating?: number | null;
    reviews_avg_rating?: number | null;
    total_order?: number;
    orders_count?: number;
    store_business_model?: string | null;
    comission?: number | null;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string; module_type: string } | null;
    vendor?: { id: number; f_name?: string | null; l_name?: string | null; status?: boolean } | null;
    store_config?: { verified_seller?: boolean } | null;
    storeConfig?: { verified_seller?: boolean } | null;
}

interface StoresIndexProps {
    stores: Paginated<StoreRow>;
    zones: Array<{ id: number; name: string }>;
    modules: ModuleSummary[];
    stats?: {
        total_store?: number;
        active_stores?: number;
        inactive_stores?: number;
        recent_stores?: number;
        total_transaction?: number;
        commission_earned?: number;
    };
    filters?: {
        search?: string;
        zone_id?: string | number | null;
        module_id?: string | number | null;
        type?: string | null;
    };
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function StoresIndexContent({ stores, zones, modules, stats, filters }: StoresIndexProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [moduleFilter, setModuleFilter] = useState(filters?.module_id ? String(filters.module_id) : '');
    const [typeFilter, setTypeFilter] = useState(filters?.type ?? 'all');
    const [deleteTarget, setDeleteTarget] = useState<StoreRow | null>(null);

    const applyFilters = (next: {
        search?: string;
        zone_id?: string;
        module_id?: string;
        type?: string;
        page?: number;
    }) => {
        router.get(
            '/admin/store/list',
            {
                search: (next.search ?? search) || undefined,
                zone_id: (next.zone_id ?? zoneFilter) || undefined,
                module_id: (next.module_id ?? moduleFilter) || undefined,
                type: (next.type ?? typeFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const toggleSetting = async (store: StoreRow, field: 'delivery' | 'take_away' | 'schedule_order', next: boolean) => {
        try {
            await axios.post(`/admin/store/toggle/${store.id}/${field}`, {
                value: next ? 1 : 0,
            });
            toast.success('Updated', `${store.name} ${field.replace('_', ' ')} updated.`);
            router.reload();
        } catch (err) {
            throw new Error(extractAxiosError(err, `Unable to update ${field}.`));
        }
    };

    const columns: ColumnDef<StoreRow>[] = [
        {
            id: 'store',
            header: 'Store & Owner',
            accessor: (s) => {
                const isVerified = Boolean(
                    s.verified_seller ?? s.store_config?.verified_seller ?? s.storeConfig?.verified_seller,
                );
                return (
                    <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-800 font-bold text-xs">
                            {(s.name?.[0] ?? 'S').toUpperCase()}
                        </div>
                        <div>
                            <div className="flex items-center gap-1.5">
                                <Link href={`/admin/store/view/${s.id}`} className="font-semibold text-slate-900 hover:text-teal-700">
                                    {s.name}
                                </Link>
                                {isVerified && <BadgeCheck className="h-4 w-4 text-sky-600" aria-label="Verified Seller" />}
                            </div>
                            <p className="text-xs text-slate-500">
                                {s.phone} · Owner: {s.vendor ? `${s.vendor.f_name ?? ''} ${s.vendor.l_name ?? ''}`.trim() : '—'}
                            </p>
                        </div>
                    </div>
                );
            },
        },
        {
            id: 'module_zone',
            header: 'Zone & Module',
            accessor: (s) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{s.zone?.name ?? '—'}</p>
                    <p className="text-slate-500">{s.module?.module_name ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'ops',
            header: 'Delivery / Takeaway / Schedule',
            accessor: (s) => (
                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                        <StatusToggle
                            checked={Boolean(s.delivery)}
                            label={`Delivery for ${s.name}`}
                            onToggle={(next) => toggleSetting(s, 'delivery', next)}
                        />
                        <span className="text-[11px] text-slate-600">Del</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <StatusToggle
                            checked={Boolean(s.take_away)}
                            label={`Take away for ${s.name}`}
                            onToggle={(next) => toggleSetting(s, 'take_away', next)}
                        />
                        <span className="text-[11px] text-slate-600">Pickup</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <StatusToggle
                            checked={Boolean(s.schedule_order)}
                            label={`Schedule order for ${s.name}`}
                            onToggle={(next) => toggleSetting(s, 'schedule_order', next)}
                        />
                        <span className="text-[11px] text-slate-600">Sched</span>
                    </div>
                </div>
            ),
        },
        {
            id: 'verified',
            header: 'Verified',
            align: 'center',
            accessor: (s) => {
                const isVerified = Boolean(
                    s.verified_seller ?? s.store_config?.verified_seller ?? s.storeConfig?.verified_seller,
                );
                return (
                    <StatusToggle
                        checked={isVerified}
                        label={`Verified seller badge for ${s.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/store/verified-seller/${s.id}`, {
                                    verified_seller: next ? 1 : 0,
                                });
                                toast.success('Verified badge updated', `${s.name} verification toggled.`);
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update verified badge.'));
                            }
                        }}
                    />
                );
            },
        },
        {
            id: 'rating',
            header: 'Orders & Rating',
            align: 'center',
            accessor: (s) => (
                <div className="text-xs tabular-nums">
                    <p className="font-semibold text-slate-800">{s.orders_count ?? s.total_order ?? 0} orders</p>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {Number(s.reviews_avg_rating ?? s.rating ?? 0).toFixed(1)}
                    </span>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (s) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(s.status)}
                        label={`Store active status for ${s.name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/store/status/${s.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success('Store status updated', `${s.name} is now ${next ? 'Active' : 'Inactive'}.`);
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update store status.'));
                            }
                        }}
                    />
                    <StatusBadge status={s.status ? 'online' : 'offline'} label={s.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (s) => (
                <div className="inline-flex items-center gap-1.5">
                    <Link
                        href={`/admin/store/view/${s.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Store 360"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                        href={`/admin/store/edit/${s.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit store"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setDeleteTarget(s)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete store"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const exportHref = `/admin/store/export/xlsx?zone_id=${zoneFilter || ''}&module_id=${moduleFilter || 'all'}&search=${encodeURIComponent(search)}`;

    return (
        <div className="space-y-5">
            {stats && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Total Stores</p>
                        <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{stats.total_store ?? stores.total}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Active Stores</p>
                        <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">{stats.active_stores ?? 0}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Inactive Stores</p>
                        <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums">{stats.inactive_stores ?? 0}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs text-slate-500">Commission Earned</p>
                        <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                            {formatCurrency(stats.commission_earned ?? 0)}
                        </p>
                    </div>
                </div>
            )}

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
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                setZoneFilter(e.target.value);
                                applyFilters({ zone_id: e.target.value, page: 1 });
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
                        <select
                            value={moduleFilter}
                            onChange={(e) => {
                                setModuleFilter(e.target.value);
                                applyFilters({ module_id: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                        >
                            <option value="all">All Modules</option>
                            {modules.map((m) => (
                                <option key={m.id} value={m.id}>
                                    {m.module_name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={typeFilter}
                            onChange={(e) => {
                                setTypeFilter(e.target.value);
                                applyFilters({ type: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                        >
                            <option value="all">All Stores</option>
                            <option value="featured">Featured</option>
                            <option value="recommended">Recommended</option>
                            <option value="suspended">Cash Suspended</option>
                        </select>
                        <a
                            href={exportHref}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <Link
                            href="/admin/store/bulk-import"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            Bulk Import
                        </Link>
                        <Link
                            href="/admin/store/add"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Store
                        </Link>
                    </div>
                }
                pagination={{
                    currentPage: stores.current_page,
                    perPage: stores.per_page,
                    total: stores.total,
                    lastPage: stores.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <StoreIcon className="h-8 w-8" />,
                    title: 'No stores found',
                    description: 'Adjust zone/module filters or create a new store.',
                }}
            />

            <ConfirmModal
                open={deleteTarget !== null}
                onOpenChange={(o) => !o && setDeleteTarget(null)}
                title="Delete Store"
                description={`Delete "${deleteTarget?.name ?? ''}"? Stores with existing orders cannot be permanently deleted.`}
                confirmLabel="Delete Store"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteTarget) return;
                    router.delete(`/admin/store/delete/${deleteTarget.id}`);
                }}
            />
        </div>
    );
}

export default function Index(props: StoresIndexProps) {
    return (
        <AdminShell
            title="Store Directory"
            subtitle="Manage multi-module stores, toggle operational channels (delivery, pickup, scheduled orders), and verify sellers."
        >
            <Head title="Stores" />
            <StoresIndexContent {...props} />
        </AdminShell>
    );
}
