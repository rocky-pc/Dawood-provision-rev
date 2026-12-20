import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Download, Eye, Pencil, Plus, Star, Trash2, Truck } from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface DeliveryManRow {
    id: number;
    f_name: string;
    l_name?: string | null;
    email: string;
    phone: string;
    zone_id?: number | null;
    vehicle_id?: number | null;
    active: boolean;
    status: boolean;
    current_orders: number;
    order_count?: number;
    assigned_order_count?: number;
    avg_rating?: number | null;
    reviews_avg_rating?: number | null;
    reviews_count?: number;
    orders_count?: number;
    zone?: { id: number; name: string } | null;
    vehicle?: { id: number; type: string } | null;
    wallet?: {
        collected_cash?: number;
        total_earning?: number;
    } | null;
}

interface DeliveryMenIndexProps {
    deliveryMen: Paginated<DeliveryManRow>;
    zones: Array<{ id: number; name: string }>;
    dmMaxOrders?: number;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
        active?: string | null;
        availability?: string | null;
    };
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function DeliveryMenContent({
    deliveryMen,
    zones,
    dmMaxOrders = 5,
    filters,
}: DeliveryMenIndexProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [availabilityFilter, setAvailabilityFilter] = useState(
        filters?.active !== undefined && filters.active !== null && filters.active !== ''
            ? String(filters.active)
            : filters?.availability === 'online'
              ? '1'
              : filters?.availability === 'offline'
                ? '0'
                : '',
    );
    const [deleteId, setDeleteId] = useState<number | null>(null);

    const applyFilters = (next: { search?: string; zone_id?: string; active?: string; page?: number }) => {
        router.get(
            '/admin/users/delivery-man/list',
            {
                search: next.search ?? search,
                zone_id: (next.zone_id ?? zoneFilter) || undefined,
                active: (next.active ?? availabilityFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<DeliveryManRow>[] = [
        {
            id: 'name',
            header: 'Deliveryman',
            accessor: (r) => (
                <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                        {(r.f_name?.[0] ?? 'D').toUpperCase()}
                        {(r.l_name?.[0] ?? '').toUpperCase()}
                    </div>
                    <div>
                        <Link
                            href={`/admin/users/delivery-man/preview/${r.id}`}
                            className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                            {r.f_name} {r.l_name ?? ''}
                        </Link>
                        <p className="text-xs text-slate-500">
                            {r.phone} · {r.email}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'zone_vehicle',
            header: 'Zone & Vehicle',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{r.zone?.name ?? 'Unassigned'}</p>
                    <p className="text-slate-500">{r.vehicle?.type ?? 'No Vehicle'}</p>
                </div>
            ),
        },
        {
            id: 'current_orders',
            header: 'Active Orders',
            align: 'center',
            accessor: (r) => {
                const count = r.current_orders ?? 0;
                const full = count >= dmMaxOrders;
                return (
                    <div className="inline-flex flex-col items-center">
                        <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                                full
                                    ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-600/20'
                                    : count > 0
                                      ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-600/20'
                                      : 'bg-slate-100 text-slate-700'
                            }`}
                        >
                            {count} / {dmMaxOrders}
                        </span>
                        <span className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                            {r.order_count ?? r.orders_count ?? 0} completed
                        </span>
                    </div>
                );
            },
        },
        {
            id: 'rating_cash',
            header: 'Rating & Cash in Hand',
            accessor: (r) => (
                <div className="text-xs tabular-nums">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        {Number(r.avg_rating ?? r.reviews_avg_rating ?? 0).toFixed(1)}
                    </span>
                    <p className="text-slate-500">Cash: {formatCurrency(r.wallet?.collected_cash ?? 0)}</p>
                </div>
            ),
        },
        {
            id: 'online_status',
            header: 'Availability (Panel Control)',
            accessor: (r) => (
                <div className="flex items-center gap-2.5">
                    <StatusToggle
                        checked={Boolean(r.active)}
                        label={`Toggle online status for ${r.f_name}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/users/delivery-man/active/${r.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success(
                                    'Availability updated',
                                    `${r.f_name} is now ${next ? 'Online' : 'Offline'}.`,
                                );
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update deliveryman availability.'));
                            }
                        }}
                    />
                    <StatusBadge status={r.active ? 'online' : 'offline'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <Link
                        href={`/admin/users/delivery-man/preview/${r.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="View 360 profile"
                    >
                        <Eye className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                        href={`/admin/users/delivery-man/edit/${r.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit deliveryman"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </Link>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete deliveryman"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <DataTable
                columns={columns}
                data={deliveryMen.data}
                search={{
                    value: search,
                    placeholder: 'Search rider name, phone, email...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                setZoneFilter(e.target.value);
                                applyFilters({ zone_id: e.target.value });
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
                            value={availabilityFilter}
                            onChange={(e) => {
                                setAvailabilityFilter(e.target.value);
                                applyFilters({ active: e.target.value });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">All Status</option>
                            <option value="1">Online Only</option>
                            <option value="0">Offline Only</option>
                        </select>
                        <a
                            href={`/admin/users/delivery-man/export/xlsx?zone_id=${zoneFilter || 'all'}&search=${encodeURIComponent(search)}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <Link
                            href="/admin/users/delivery-man/add"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Add Deliveryman
                        </Link>
                    </div>
                }
                pagination={{
                    currentPage: deliveryMen.current_page,
                    perPage: deliveryMen.per_page,
                    total: deliveryMen.total,
                    lastPage: deliveryMen.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <Truck className="h-8 w-8" />,
                    title: 'No approved deliverymen found',
                    description: 'Add a rider or approve pending applications to manage your Singapore fleet.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Deliveryman"
                description="Riders with ride or order history cannot be permanently deleted; set them offline or inactive instead."
                confirmLabel="Delete Rider"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/users/delivery-man/delete/${deleteId}`);
                    }
                }}
            />
        </div>
    );
}

export default function Index(props: DeliveryMenIndexProps) {
    return (
        <AdminShell
            title="Panel-Managed Delivery Fleet"
            subtitle="Toggle rider Online/Offline availability directly from the panel and monitor active order load."
        >
            <Head title="Delivery Fleet" />
            <DeliveryMenContent {...props} />
        </AdminShell>
    );
}
