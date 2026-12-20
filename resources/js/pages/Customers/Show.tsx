import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Award,
    Crown,
    Download,
    MapPin,
    ShoppingBag,
    Wallet,
} from 'lucide-react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface AddressRow {
    id: number;
    address_type?: string | null;
    contact_person_name?: string | null;
    contact_person_number?: string | null;
    address?: string | null;
    floor?: string | null;
    house?: string | null;
    road?: string | null;
}

interface OrderRow {
    id: number;
    order_status: string;
    order_amount: number;
    payment_method?: string | null;
    created_at?: string | null;
    store?: { id: number; name: string } | null;
}

interface CustomerDetail {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
    email?: string | null;
    status: boolean;
    pro_status?: boolean;
    wallet_balance?: number;
    loyalty_point?: number;
    order_count?: number;
    ref_code?: string | null;
    created_at?: string | null;
    addresses?: AddressRow[];
    zone?: { id: number; name: string } | null;
    active_pro_customer_subscription?: {
        id: number;
        plan_name?: string;
        end_at?: string | null;
        status?: string;
    } | null;
}

interface CustomerShowProps {
    customer: CustomerDetail;
    orders?: Paginated<OrderRow> | OrderRow[];
    addresses?: AddressRow[];
    totalOrderAmount?: number;
    stats?: {
        total_orders?: number;
        total_spent?: number;
        wallet_balance?: number;
        loyalty_point?: number;
    };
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

function CustomerShowContent({ customer, orders, addresses, stats }: CustomerShowProps) {
    const toast = useToast();
    const orderRows = unwrapRows(orders);
    const addressList = addresses ?? customer.addresses ?? [];

    const orderColumns: ColumnDef<OrderRow>[] = [
        {
            id: 'id',
            header: 'Order #',
            accessor: (o) => (
                <Link href={`/admin/order/details/${o.id}`} className="font-semibold text-teal-700 hover:underline">
                    #{o.id}
                </Link>
            ),
        },
        { id: 'store', header: 'Store', accessor: (o) => o.store?.name ?? '—' },
        {
            id: 'amount',
            header: 'Total',
            align: 'right',
            accessor: (o) => <span className="tabular-nums font-semibold">{formatCurrency(o.order_amount)}</span>,
        },
        {
            id: 'payment',
            header: 'Payment',
            accessor: (o) => <span className="capitalize text-xs text-slate-600">{o.payment_method ?? '—'}</span>,
        },
        { id: 'status', header: 'Status', accessor: (o) => <StatusBadge status={o.order_status} /> },
        {
            id: 'created_at',
            header: 'Date',
            accessor: (o) => <span className="text-xs text-slate-500">{formatDateTime(o.created_at)}</span>,
        },
    ];

    return (
        <div className="space-y-5">
            {/* Profile Header */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-full bg-teal-700 text-lg font-bold text-white">
                        {(customer.f_name?.[0] ?? 'C').toUpperCase()}
                        {(customer.l_name?.[0] ?? '').toUpperCase()}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900">
                                {`${customer.f_name ?? ''} ${customer.l_name ?? ''}`.trim() || `Customer #${customer.id}`}
                            </h2>
                            <StatusBadge
                                status={customer.status ? 'approved' : 'denied'}
                                label={customer.status ? 'Active' : 'Blocked'}
                            />
                            {customer.pro_status && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-amber-600/20">
                                    <Crown className="h-3 w-3" />
                                    Pro Member
                                </span>
                            )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                            {customer.phone ?? '—'} · {customer.email ?? '—'} · Joined {formatDateTime(customer.created_at)}
                            {customer.ref_code ? ` · Ref: ${customer.ref_code}` : ''}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <span className="text-xs font-medium text-slate-700">Account Active:</span>
                        <StatusToggle
                            checked={Boolean(customer.status)}
                            label="Toggle customer account status"
                            onToggle={async (next) => {
                                try {
                                    await axios.post(`/admin/users/customer/status/${customer.id}`, {
                                        status: next ? 1 : 0,
                                    });
                                    toast.success('Updated', `Customer is now ${next ? 'Active' : 'Blocked'}.`);
                                    router.reload();
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update status.'));
                                }
                            }}
                        />
                    </div>
                    <Link
                        href={`/admin/users/customer/wallet/add-fund?customer_id=${customer.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <Wallet className="h-3.5 w-3.5" />
                        Add Wallet Fund
                    </Link>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Wallet Balance</span>
                        <Wallet className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {formatCurrency(stats?.wallet_balance ?? customer.wallet_balance ?? 0)}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Loyalty Points</span>
                        <Award className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {Number(stats?.loyalty_point ?? customer.loyalty_point ?? 0).toFixed(0)} pts
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Orders</span>
                        <ShoppingBag className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {stats?.total_orders ?? customer.order_count ?? orderRows.length}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>ProCustomer Plan</span>
                        <Crown className="h-4 w-4 text-amber-600" />
                    </div>
                    <p className="mt-2 text-base font-bold text-slate-900">
                        {customer.active_pro_customer_subscription?.plan_name ?? (customer.pro_status ? 'Active Pro' : 'Standard')}
                    </p>
                    {customer.active_pro_customer_subscription?.end_at && (
                        <p className="mt-1 text-xs text-slate-500">
                            Expires {formatDateTime(customer.active_pro_customer_subscription.end_at)}
                        </p>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Saved Addresses */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-3">
                        <MapPin className="h-4 w-4 text-teal-700" />
                        <h3 className="text-sm font-semibold text-slate-900">Saved Addresses ({addressList.length})</h3>
                    </div>
                    {addressList.length === 0 ? (
                        <p className="text-xs text-slate-500 py-4 text-center">No saved delivery addresses.</p>
                    ) : (
                        <div className="space-y-3">
                            {addressList.map((addr) => (
                                <div key={addr.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="font-semibold uppercase text-teal-800">
                                            {addr.address_type ?? 'Home'}
                                        </span>
                                        <span className="text-slate-500">{addr.contact_person_number ?? ''}</span>
                                    </div>
                                    <p className="mt-1 text-slate-800">{addr.address ?? '—'}</p>
                                    {(addr.house || addr.floor || addr.road) && (
                                        <p className="mt-0.5 text-slate-500">
                                            {[addr.house && `Unit ${addr.house}`, addr.floor && `Floor ${addr.floor}`, addr.road]
                                                .filter(Boolean)
                                                .join(' · ')}
                                        </p>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Recent Orders */}
                <div className="lg:col-span-2">
                    <DataTable
                        columns={orderColumns}
                        data={orderRows}
                        toolbarSlot={
                            <a
                                href={`/admin/users/customer/export/xlsx`}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Download className="h-3.5 w-3.5" />
                                Export Customers
                            </a>
                        }
                        emptyState={{
                            icon: <ShoppingBag className="h-8 w-8" />,
                            title: 'No orders placed yet',
                            description: 'Orders placed by this customer will appear here.',
                        }}
                    />
                </div>
            </div>
        </div>
    );
}

export default function Show(props: CustomerShowProps) {
    const fullName = `${props.customer.f_name ?? ''} ${props.customer.l_name ?? ''}`.trim() || `Customer #${props.customer.id}`;
    return (
        <AdminShell
            title={`${fullName} — Customer Profile`}
            subtitle="Inspect customer addresses, wallet & loyalty balances, ProCustomer status, and recent orders."
            actions={
                <Link
                    href="/admin/users/customer/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Customers
                </Link>
            }
        >
            <Head title={`${fullName} - Customer`} />
            <CustomerShowContent {...props} />
        </AdminShell>
    );
}
