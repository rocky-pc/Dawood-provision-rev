import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Banknote,
    CheckCircle2,
    ClipboardList,
    Pencil,
    ShoppingBag,
    Star,
    User,
    Wallet,
} from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type TabKey = 'overview' | 'orders' | 'transactions' | 'reviews' | 'profile';

interface OrderItemRow {
    id: number;
    order_status: string;
    order_amount: number;
    delivery_charge: number;
    dm_tips?: number;
    created_at?: string | null;
    store?: { id: number; name: string } | null;
}

interface TransactionItemRow {
    id: number;
    order_id: number;
    delivery_charge: number;
    dm_tips: number;
    delivery_fee_comission?: number;
    received_by?: string | null;
    status?: string | null;
    created_at?: string | null;
}

interface ReviewItemRow {
    id: number;
    order_id?: number | null;
    rating: number;
    comment?: string | null;
    status: boolean;
    created_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null } | null;
}

interface DeliveryManDetail {
    id: number;
    f_name: string;
    l_name?: string | null;
    email: string;
    phone: string;
    active: boolean;
    status: boolean;
    application_status: string;
    earning?: boolean;
    identity_type?: string | null;
    identity_number?: string | null;
    current_orders: number;
    order_count?: number;
    assigned_order_count?: number;
    avg_rating?: number | null;
    reviews_avg_rating?: number | null;
    reviews_count?: number;
    orders_count?: number;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
    vehicle?: { id: number; type: string; max_weight?: number } | null;
    wallet?: {
        collected_cash: number;
        total_earning: number;
        total_withdrawn: number;
        pending_withdraw: number;
    } | null;
}

interface ShowProps {
    deliveryMan: DeliveryManDetail;
    wallet?: DeliveryManDetail['wallet'];
    orders?: Paginated<OrderItemRow> | OrderItemRow[];
    transactions?: Paginated<TransactionItemRow> | TransactionItemRow[];
    reviews?: Paginated<ReviewItemRow> | ReviewItemRow[];
    initialTab?: TabKey;
}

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

function ShowContent({
    deliveryMan,
    wallet: walletProp,
    orders,
    transactions,
    reviews,
    initialTab = 'overview',
}: ShowProps) {
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<TabKey>(initialTab);

    const orderRows = unwrapRows(orders);
    const transactionRows = unwrapRows(transactions);
    const reviewRows = unwrapRows(reviews);

    const wallet = deliveryMan.wallet ?? walletProp;
    const withdrawableBalance = Math.max(
        0,
        (wallet?.total_earning ?? 0) - (wallet?.total_withdrawn ?? 0) - (wallet?.pending_withdraw ?? 0),
    );

    const tabs: Array<{ key: TabKey; label: string }> = [
        { key: 'overview', label: 'Overview' },
        { key: 'orders', label: `Orders (${orderRows.length})` },
        { key: 'transactions', label: `Transactions (${transactionRows.length})` },
        { key: 'reviews', label: `Reviews (${deliveryMan.reviews_count ?? reviewRows.length})` },
        { key: 'profile', label: 'Profile Info' },
    ];

    const orderColumns: ColumnDef<OrderItemRow>[] = [
        {
            id: 'id',
            header: 'Order',
            accessor: (o) => (
                <Link href={`/admin/order/details/${o.id}`} className="font-semibold text-teal-700 hover:underline">
                    #{o.id}
                </Link>
            ),
        },
        { id: 'store', header: 'Store', accessor: (o) => o.store?.name ?? '—' },
        {
            id: 'order_amount',
            header: 'Order Amount',
            align: 'right',
            accessor: (o) => <span className="tabular-nums">{formatCurrency(o.order_amount)}</span>,
        },
        {
            id: 'delivery_charge',
            header: 'Delivery Fee',
            align: 'right',
            accessor: (o) => <span className="tabular-nums font-medium">{formatCurrency(o.delivery_charge)}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (o) => <StatusBadge status={o.order_status} />,
        },
        {
            id: 'created_at',
            header: 'Date',
            accessor: (o) => <span className="text-xs text-slate-500">{formatDateTime(o.created_at)}</span>,
        },
    ];

    const transactionColumns: ColumnDef<TransactionItemRow>[] = [
        {
            id: 'order_id',
            header: 'Order ID',
            accessor: (t) => (
                <Link href={`/admin/order/details/${t.order_id}`} className="font-semibold text-teal-700 hover:underline">
                    #{t.order_id}
                </Link>
            ),
        },
        {
            id: 'delivery_charge',
            header: 'Delivery Charge',
            align: 'right',
            accessor: (t) => <span className="tabular-nums font-medium">{formatCurrency(t.delivery_charge)}</span>,
        },
        {
            id: 'dm_tips',
            header: 'Tips',
            align: 'right',
            accessor: (t) => <span className="tabular-nums">{formatCurrency(t.dm_tips)}</span>,
        },
        {
            id: 'received_by',
            header: 'Received By',
            accessor: (t) => <span className="capitalize text-xs font-medium text-slate-700">{t.received_by ?? '—'}</span>,
        },
        {
            id: 'status',
            header: 'Ledger Status',
            accessor: (t) => <StatusBadge status={t.status ?? 'completed'} />,
        },
        {
            id: 'created_at',
            header: 'Timestamp',
            accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.created_at)}</span>,
        },
    ];

    const reviewColumns: ColumnDef<ReviewItemRow>[] = [
        {
            id: 'order_id',
            header: 'Order',
            accessor: (r) => (r.order_id ? `#${r.order_id}` : '—'),
        },
        {
            id: 'customer',
            header: 'Customer',
            accessor: (r) => (r.customer ? `${r.customer.f_name ?? ''} ${r.customer.l_name ?? ''}`.trim() || 'Customer' : 'Customer'),
        },
        {
            id: 'rating',
            header: 'Rating',
            accessor: (r) => (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {r.rating} / 5
                </span>
            ),
        },
        {
            id: 'comment',
            header: 'Comment',
            accessor: (r) => <span className="text-xs text-slate-600">{r.comment || 'No comment'}</span>,
        },
        {
            id: 'created_at',
            header: 'Date',
            accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>,
        },
    ];

    return (
        <div className="space-y-5">
            {/* Header Summary Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-lg font-bold text-white">
                        {(deliveryMan.f_name?.[0] ?? 'D').toUpperCase()}
                        {(deliveryMan.l_name?.[0] ?? '').toUpperCase()}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900">
                                {deliveryMan.f_name} {deliveryMan.l_name ?? ''}
                            </h2>
                            <StatusBadge status={deliveryMan.active ? 'online' : 'offline'} />
                            <StatusBadge status={deliveryMan.application_status} />
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                            {deliveryMan.phone} · {deliveryMan.email} · Zone: {deliveryMan.zone?.name ?? 'Unassigned'} · Vehicle:{' '}
                            {deliveryMan.vehicle?.type ?? 'Unassigned'}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <span className="text-xs font-medium text-slate-700">Panel Availability:</span>
                        <StatusToggle
                            checked={Boolean(deliveryMan.active)}
                            label={`Toggle online status for ${deliveryMan.f_name}`}
                            onToggle={async (next) => {
                                try {
                                    await axios.post(`/admin/users/delivery-man/active/${deliveryMan.id}`, {
                                        status: next ? 1 : 0,
                                    });
                                    toast.success(
                                        'Availability updated',
                                        `${deliveryMan.f_name} is now ${next ? 'Online' : 'Offline'}.`,
                                    );
                                    router.reload();
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update availability.'));
                                }
                            }}
                        />
                    </div>
                    <Link
                        href={`/admin/users/delivery-man/edit/${deliveryMan.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit Rider
                    </Link>
                </div>
            </div>

            {/* 5 Active Tabs (Loyalty & Refer & Earn strictly omitted) */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
                {tabs.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setActiveTab(t.key)}
                        className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                            activeTab === t.key
                                ? 'bg-teal-700 text-white'
                                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {activeTab === 'overview' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Completed Orders</span>
                                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {deliveryMan.order_count ?? deliveryMan.orders_count ?? 0}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                                Active right now: {deliveryMan.current_orders ?? 0}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Total Earnings</span>
                                <Wallet className="h-4 w-4 text-teal-700" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {formatCurrency(wallet?.total_earning ?? 0)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                                Withdrawable: {formatCurrency(withdrawableBalance)}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Cash in Hand (COD)</span>
                                <Banknote className="h-4 w-4 text-amber-600" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {formatCurrency(wallet?.collected_cash ?? 0)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                                Total withdrawn: {formatCurrency(wallet?.total_withdrawn ?? 0)}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Average Rating</span>
                                <Star className="h-4 w-4 text-amber-500" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {Number(deliveryMan.avg_rating ?? deliveryMan.reviews_avg_rating ?? 0).toFixed(2)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 tabular-nums">
                                Based on {deliveryMan.reviews_count ?? reviewRows.length} reviews
                            </p>
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                        <div className="mb-3 flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-slate-900">Recent Assigned Orders</h3>
                            <button
                                type="button"
                                onClick={() => setActiveTab('orders')}
                                className="text-xs font-semibold text-teal-700 hover:underline"
                            >
                                View all orders →
                            </button>
                        </div>
                        <DataTable columns={orderColumns} data={orderRows.slice(0, 5)} />
                    </div>
                </div>
            )}

            {activeTab === 'orders' && (
                <DataTable
                    columns={orderColumns}
                    data={orderRows}
                    emptyState={{
                        icon: <ShoppingBag className="h-8 w-8" />,
                        title: 'No orders yet',
                        description: 'Orders assigned to this deliveryman will appear here.',
                    }}
                />
            )}

            {activeTab === 'transactions' && (
                <DataTable
                    columns={transactionColumns}
                    data={transactionRows}
                    emptyState={{
                        icon: <ClipboardList className="h-8 w-8" />,
                        title: 'No ledger transactions',
                        description: 'Completed delivery fee settlements will appear here.',
                    }}
                />
            )}

            {activeTab === 'reviews' && (
                <DataTable
                    columns={reviewColumns}
                    data={reviewRows}
                    emptyState={{
                        icon: <Star className="h-8 w-8" />,
                        title: 'No reviews yet',
                        description: 'Customer ratings for this rider will appear here.',
                    }}
                />
            )}

            {activeTab === 'profile' && (
                <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
                    <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                        <User className="h-4 w-4 text-teal-700" />
                        <h3 className="text-sm font-semibold text-slate-900">Rider Profile Information</h3>
                    </div>
                    <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-sm">
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Full Name</dt>
                            <dd className="mt-1 font-semibold text-slate-900">
                                {deliveryMan.f_name} {deliveryMan.l_name ?? ''}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Email</dt>
                            <dd className="mt-1 text-slate-800">{deliveryMan.email}</dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Phone</dt>
                            <dd className="mt-1 text-slate-800">{deliveryMan.phone}</dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Singapore Zone</dt>
                            <dd className="mt-1 font-medium text-slate-800">{deliveryMan.zone?.name ?? '—'}</dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Vehicle Category</dt>
                            <dd className="mt-1 font-medium text-slate-800">
                                {deliveryMan.vehicle?.type ?? '—'}
                                {deliveryMan.vehicle?.max_weight ? ` (Max ${deliveryMan.vehicle.max_weight} kg)` : ''}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Compensation Model</dt>
                            <dd className="mt-1 text-slate-800">
                                {deliveryMan.earning ? 'Freelancer / Commission' : 'Salary Based'}
                            </dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Identity Type</dt>
                            <dd className="mt-1 uppercase text-slate-800">{deliveryMan.identity_type ?? '—'}</dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Identity Number</dt>
                            <dd className="mt-1 font-mono text-slate-800">{deliveryMan.identity_number ?? '—'}</dd>
                        </div>
                        <div>
                            <dt className="text-xs font-medium text-slate-500">Joined At</dt>
                            <dd className="mt-1 text-slate-800">{formatDateTime(deliveryMan.created_at)}</dd>
                        </div>
                    </dl>
                </div>
            )}
        </div>
    );
}

export default function Show(props: ShowProps) {
    return (
        <AdminShell
            title="Deliveryman 360 View"
            subtitle="Monitor rider availability, active orders, earnings ledger, reviews, and profile details."
            actions={
                <Link
                    href="/admin/users/delivery-man/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Fleet
                </Link>
            }
        >
            <Head title={`${props.deliveryMan.f_name} ${props.deliveryMan.l_name ?? ''} - Profile`} />
            <ShowContent {...props} />
        </AdminShell>
    );
}
