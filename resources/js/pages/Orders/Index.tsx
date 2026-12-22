import { Head, Link, router } from '@inertiajs/react';
import {
    CalendarClock,
    Download,
    Eye,
    FileText,
    Filter,
    Pill,
    Printer,
    Repeat,
    RotateCcw,
    ShoppingBag,
    Store as StoreIcon,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type OrderStatusTab =
    | 'all'
    | 'scheduled'
    | 'repeat'
    | 'pending'
    | 'accepted'
    | 'processing'
    | 'item_on_the_way'
    | 'delivered'
    | 'canceled'
    | 'failed'
    | 'refunded';

interface OrderRow {
    id: number;
    display_id?: string | null;
    order_status: string;
    payment_status?: string | null;
    payment_method?: string | null;
    order_amount: number;
    order_type?: string | null;
    scheduled?: boolean;
    schedule_at?: string | null;
    repeat_type?: string | null;
    parent_order_id?: number | null;
    prescription_order?: boolean;
    is_pos?: boolean;
    edited?: boolean;
    items_count?: number;
    details_sum_quantity?: number;
    created_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    store?: { id: number; name: string } | null;
    zone?: { id: number; name: string } | null;
    delivery_man?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
}

interface OrdersIndexProps {
    orders: Paginated<OrderRow> | OrderRow[];
    status?: string;
    stores?: Array<{ id: number; name: string }>;
    zones?: Array<{ id: number; name: string }>;
    statusCounts?: Record<string, number>;
    filters?: {
        search?: string;
        store_id?: string | number | null;
        zone_id?: string | number | null;
        order_type?: string | null;
        from_date?: string | null;
        to_date?: string | null;
    };
}

const STATUS_TABS: Array<{ key: OrderStatusTab; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'repeat', label: 'Repeat' },
    { key: 'pending', label: 'Pending' },
    { key: 'accepted', label: 'Accepted' },
    { key: 'processing', label: 'Processing' },
    { key: 'item_on_the_way', label: 'On The Way' },
    { key: 'delivered', label: 'Delivered' },
    { key: 'canceled', label: 'Canceled' },
    { key: 'failed', label: 'Failed' },
    { key: 'refunded', label: 'Refunded' },
];

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function OrdersIndexContent({
    orders,
    status = 'all',
    stores = [],
    zones = [],
    statusCounts = {},
    filters,
}: OrdersIndexProps) {
    const activeTab = (STATUS_TABS.some((t) => t.key === status) ? status : 'all') as OrderStatusTab;
    const rows = unwrapRows(orders);
    const pagination = !Array.isArray(orders) ? orders : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeId, setStoreId] = useState(filters?.store_id ? String(filters.store_id) : '');
    const [zoneId, setZoneId] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [orderType, setOrderType] = useState(filters?.order_type ?? '');
    const [fromDate, setFromDate] = useState(filters?.from_date ?? '');
    const [toDate, setToDate] = useState(filters?.to_date ?? '');

    const applyFilters = (next?: {
        tab?: OrderStatusTab;
        search?: string;
        store_id?: string;
        zone_id?: string;
        order_type?: string;
        from_date?: string;
        to_date?: string;
        page?: number;
    }) => {
        const targetTab = next?.tab ?? activeTab;
        router.get(
            `/admin/order/list/${targetTab}`,
            {
                search: (next?.search ?? search) || undefined,
                store_id: (next?.store_id ?? storeId) || undefined,
                zone_id: (next?.zone_id ?? zoneId) || undefined,
                order_type: (next?.order_type ?? orderType) || undefined,
                from_date: (next?.from_date ?? fromDate) || undefined,
                to_date: (next?.to_date ?? toDate) || undefined,
                page: next?.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetFilters = () => {
        setSearch('');
        setStoreId('');
        setZoneId('');
        setOrderType('');
        setFromDate('');
        setToDate('');
        router.get(`/admin/order/list/${activeTab}`, {}, { preserveState: true, replace: true });
    };

    const handleFilterSubmit = (e: FormEvent) => {
        e.preventDefault();
        applyFilters({ page: 1 });
    };

    const buildExportUrl = (format: 'csv' | 'excel') => {
        const params = new URLSearchParams();
        if (search) params.set('search', search);
        if (storeId) params.set('store_id', storeId);
        if (zoneId) params.set('zone_id', zoneId);
        if (orderType) params.set('order_type', orderType);
        if (fromDate) params.set('from_date', fromDate);
        if (toDate) params.set('to_date', toDate);
        const qs = params.toString();
        return `/admin/order/export-orders/${format}/${activeTab}/order${qs ? `?${qs}` : ''}`;
    };

    const columns: ColumnDef<OrderRow>[] = [
        {
            id: 'id',
            header: 'Order ID',
            accessor: (o) => {
                const isRepeatParent = Boolean(o.repeat_type && !o.parent_order_id);
                const href = isRepeatParent ? `/admin/order/repeat/${o.id}` : `/admin/order/details/${o.id}`;
                return (
                    <div className="space-y-1">
                        <Link href={href} className="font-mono font-semibold text-teal-700 hover:underline">
                            #{o.display_id || o.id}
                        </Link>
                        <div className="flex flex-wrap items-center gap-1">
                            {o.is_pos && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                                    POS
                                </span>
                            )}
                            {o.repeat_type && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                                    <Repeat className="h-2.5 w-2.5" />
                                    {o.repeat_type}
                                </span>
                            )}
                            {o.prescription_order && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800">
                                    <Pill className="h-2.5 w-2.5" />
                                    Rx
                                </span>
                            )}
                            {o.scheduled && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    <CalendarClock className="h-2.5 w-2.5" />
                                    Scheduled
                                </span>
                            )}
                            {o.edited && (
                                <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700">
                                    Edited
                                </span>
                            )}
                        </div>
                    </div>
                );
            },
        },
        {
            id: 'date',
            header: 'Order Date',
            accessor: (o) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{formatDateTime(o.created_at)}</p>
                    {o.schedule_at && o.scheduled && (
                        <p className="text-[11px] text-amber-700">Slot: {formatDateTime(o.schedule_at)}</p>
                    )}
                </div>
            ),
        },
        {
            id: 'customer',
            header: 'Customer',
            accessor: (o) =>
                o.customer ? (
                    <div className="text-xs">
                        <Link
                            href={`/admin/users/customer/view/${o.customer.id}`}
                            className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                            {o.customer.f_name ?? ''} {o.customer.l_name ?? ''}
                        </Link>
                        <p className="text-slate-500">{o.customer.phone ?? '—'}</p>
                    </div>
                ) : (
                    <span className="text-xs text-slate-400">Guest / Walk-in</span>
                ),
        },
        {
            id: 'store',
            header: 'Store & Zone',
            accessor: (o) => (
                <div className="text-xs">
                    <div className="flex items-center gap-1 font-medium text-slate-800">
                        <StoreIcon className="h-3 w-3 text-slate-400" />
                        <span>{o.store?.name ?? '—'}</span>
                    </div>
                    {o.zone?.name && <p className="text-[11px] text-slate-500">{o.zone.name}</p>}
                </div>
            ),
        },
        {
            id: 'amount',
            header: 'Total & Payment',
            align: 'right',
            accessor: (o) => (
                <div className="text-right">
                    <p className="font-semibold tabular-nums text-slate-900">{formatCurrency(o.order_amount)}</p>
                    <div className="mt-0.5 flex items-center justify-end gap-1.5">
                        <StatusBadge status={o.payment_status ?? 'unpaid'} />
                        <span className="text-[10px] uppercase text-slate-400">
                            {(o.payment_method ?? '').replace(/_/g, ' ')}
                        </span>
                    </div>
                </div>
            ),
        },
        {
            id: 'deliveryman',
            header: 'Deliveryman',
            accessor: (o) =>
                o.delivery_man ? (
                    <div className="text-xs">
                        <p className="font-medium text-slate-800">
                            {o.delivery_man.f_name ?? ''} {o.delivery_man.l_name ?? ''}
                        </p>
                        <p className="text-slate-500">{o.delivery_man.phone ?? ''}</p>
                    </div>
                ) : (
                    <span className="text-xs text-slate-400">
                        {o.order_type === 'take_away' ? 'Take Away' : 'Unassigned'}
                    </span>
                ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (o) => {
                const qty = o.items_count ?? o.details_sum_quantity;
                return (
                    <div className="space-y-1">
                        <StatusBadge status={o.order_status} />
                        {typeof qty === 'number' && (
                            <p className="text-[11px] text-slate-500">{qty} item(s)</p>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (o) => {
                const isRepeatParent = Boolean(o.repeat_type && !o.parent_order_id);
                return (
                    <div className="inline-flex items-center gap-1">
                        <Link
                            href={isRepeatParent ? `/admin/order/repeat/${o.id}` : `/admin/order/details/${o.id}`}
                            title="View Order 360"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                            <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <a
                            href={`/admin/order/generate-invoice/${o.id}`}
                            target="_blank"
                            rel="noreferrer"
                            title="A4 Invoice"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                            <FileText className="h-3.5 w-3.5" />
                        </a>
                        <a
                            href={`/admin/order/print-invoice/${o.id}`}
                            target="_blank"
                            rel="noreferrer"
                            title="80mm Thermal Receipt"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        >
                            <Printer className="h-3.5 w-3.5" />
                        </a>
                    </div>
                );
            },
        },
    ];

    return (
        <div className="space-y-5">
            {/* 11 Status Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
                {STATUS_TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    const count = statusCounts[tab.key];
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => applyFilters({ tab: tab.key, page: 1 })}
                            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                                active
                                    ? 'bg-teal-700 text-white shadow-xs'
                                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                            }`}
                        >
                            <span>{tab.label}</span>
                            {typeof count === 'number' && (
                                <span
                                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                                        active ? 'bg-teal-800 text-white' : 'bg-slate-100 text-slate-600'
                                    }`}
                                >
                                    {count}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Filter Bar */}
            <form
                onSubmit={handleFilterSubmit}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
            >
                <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Store
                    </label>
                    <select
                        value={storeId}
                        onChange={(e) => {
                            setStoreId(e.target.value);
                            applyFilters({ store_id: e.target.value, page: 1 });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">All Stores</option>
                        {stores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Zone
                    </label>
                    <select
                        value={zoneId}
                        onChange={(e) => {
                            setZoneId(e.target.value);
                            applyFilters({ zone_id: e.target.value, page: 1 });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">All Zones</option>
                        {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                                {z.name}
                            </option>
                        ))}
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        Order Type
                    </label>
                    <select
                        value={orderType}
                        onChange={(e) => {
                            setOrderType(e.target.value);
                            applyFilters({ order_type: e.target.value, page: 1 });
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">All Types</option>
                        <option value="delivery">Delivery</option>
                        <option value="take_away">Take Away</option>
                        <option value="pos">POS</option>
                    </select>
                </div>

                <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        From Date
                    </label>
                    <input
                        type="date"
                        value={fromDate}
                        onChange={(e) => setFromDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                    />
                </div>

                <div>
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                        To Date
                    </label>
                    <input
                        type="date"
                        value={toDate}
                        onChange={(e) => setToDate(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                    />
                </div>

                <div className="flex items-center gap-2">
                    <button
                        type="submit"
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                        <Filter className="h-3.5 w-3.5" />
                        Apply
                    </button>
                    <button
                        type="button"
                        onClick={resetFilters}
                        title="Reset filters"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-1.5 text-slate-600 hover:bg-slate-50"
                    >
                        <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                </div>
            </form>

            {/* Orders Table */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search order #, customer, phone...',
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
                              onPageChange: (page) => applyFilters({ page }),
                          }
                        : undefined
                }
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <a
                            href={buildExportUrl('csv')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            CSV
                        </a>
                        <a
                            href={buildExportUrl('excel')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Excel
                        </a>
                    </div>
                }
                emptyState={{
                    icon: <ShoppingBag className="h-8 w-8" />,
                    title: 'No orders match this status',
                    description: 'Try switching status tabs or clearing active store/zone filters.',
                }}
            />
        </div>
    );
}

export default function Index(props: OrdersIndexProps) {
    const activeStatus = props.status ?? 'all';
    return (
        <AdminShell
            title="Order Management"
            subtitle={`Monitor, dispatch, edit, and export module orders (${activeStatus.replace(/_/g, ' ')}).`}
            actions={
                <Link
                    href="/admin/pos"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    Open POS Terminal
                </Link>
            }
        >
            <Head title={`Orders - ${activeStatus}`} />
            <OrdersIndexContent {...props} />
        </AdminShell>
    );
}
