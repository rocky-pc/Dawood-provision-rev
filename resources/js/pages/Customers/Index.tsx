import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Award, Crown, Download, Eye, ShoppingBag, Users, Wallet } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface CustomerRow {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    email?: string | null;
    phone?: string | null;
    status: boolean;
    pro_status?: boolean;
    order_count?: number;
    orders_count?: number;
    wallet_balance?: number;
    loyalty_point?: number;
    created_at?: string | null;
    zone?: { id: number; name: string } | null;
}

interface CustomersIndexProps {
    customers: Paginated<CustomerRow>;
    zones?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
        order_wise?: string | null;
        status?: string | null;
    };
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function CustomersIndexContent({ customers, zones = [], filters }: CustomersIndexProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : '');
    const [statusFilter, setStatusFilter] = useState(filters?.status ?? '');

    const applyFilters = (next: { search?: string; zone_id?: string; status?: string; page?: number }) => {
        router.get(
            '/admin/users/customer/list',
            {
                search: (next.search ?? search) || undefined,
                zone_id: (next.zone_id ?? zoneFilter) || undefined,
                status: (next.status ?? statusFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<CustomerRow>[] = [
        {
            id: 'customer',
            header: 'Customer',
            accessor: (c) => (
                <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-50 text-xs font-bold text-teal-800">
                        {(c.f_name?.[0] ?? 'C').toUpperCase()}
                        {(c.l_name?.[0] ?? '').toUpperCase()}
                    </div>
                    <div>
                        <div className="flex items-center gap-1.5">
                            <Link
                                href={`/admin/users/customer/view/${c.id}`}
                                className="font-semibold text-slate-900 hover:text-teal-700"
                            >
                                {`${c.f_name ?? ''} ${c.l_name ?? ''}`.trim() || `Customer #${c.id}`}
                            </Link>
                            {c.pro_status && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-600/20">
                                    <Crown className="h-2.5 w-2.5" />
                                    PRO
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-slate-500">
                            {c.phone ?? '—'} · {c.email ?? '—'}
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'orders',
            header: 'Total Orders',
            align: 'center',
            accessor: (c) => (
                <span className="inline-flex items-center gap-1 font-semibold text-slate-800 tabular-nums">
                    <ShoppingBag className="h-3.5 w-3.5 text-slate-400" />
                    {c.orders_count ?? c.order_count ?? 0}
                </span>
            ),
        },
        {
            id: 'wallet_loyalty',
            header: 'Wallet & Loyalty',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    <p className="inline-flex items-center gap-1 font-medium text-emerald-700">
                        <Wallet className="h-3 w-3" />
                        {formatCurrency(c.wallet_balance ?? 0)}
                    </p>
                    <p className="flex items-center gap-1 text-slate-500">
                        <Award className="h-3 w-3 text-amber-500" />
                        {Number(c.loyalty_point ?? 0).toFixed(0)} pts
                    </p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Active / Block',
            accessor: (c) => (
                <div className="flex items-center gap-2.5">
                    <StatusToggle
                        checked={Boolean(c.status)}
                        label={`Toggle status for ${c.f_name ?? c.id}`}
                        confirm={
                            c.status
                                ? {
                                      title: 'Block Customer Account?',
                                      description: `Blocking ${c.f_name ?? 'this customer'} will prevent them from placing new orders.`,
                                      confirmLabel: 'Block Customer',
                                  }
                                : undefined
                        }
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/users/customer/status/${c.id}`, {
                                    status: next ? 1 : 0,
                                });
                                toast.success(
                                    'Customer status updated',
                                    `${c.f_name ?? 'Customer'} is now ${next ? 'Active' : 'Blocked'}.`,
                                );
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update customer status.'));
                            }
                        }}
                    />
                    <StatusBadge status={c.status ? 'approved' : 'denied'} label={c.status ? 'Active' : 'Blocked'} />
                </div>
            ),
        },
        {
            id: 'joined',
            header: 'Joined',
            accessor: (c) => <span className="text-xs text-slate-500">{formatDateTime(c.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (c) => (
                <Link
                    href={`/admin/users/customer/view/${c.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                    <Eye className="h-3.5 w-3.5" />
                    View
                </Link>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <DataTable
                columns={columns}
                data={customers.data}
                search={{
                    value: search,
                    placeholder: 'Search customer name, phone, email...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        {zones.length > 0 && (
                            <select
                                value={zoneFilter}
                                onChange={(e) => {
                                    setZoneFilter(e.target.value);
                                    applyFilters({ zone_id: e.target.value, page: 1 });
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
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
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value);
                                applyFilters({ status: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Status</option>
                            <option value="1">Active Only</option>
                            <option value="0">Blocked Only</option>
                        </select>
                        <a
                            href={`/admin/users/customer/export/xlsx?zone_id=${zoneFilter}&search=${encodeURIComponent(search)}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <Link
                            href="/admin/users/customer/settings"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                        >
                            Customer Settings
                        </Link>
                    </div>
                }
                pagination={{
                    currentPage: customers.current_page,
                    perPage: customers.per_page,
                    total: customers.total,
                    lastPage: customers.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <Users className="h-8 w-8" />,
                    title: 'No customers found',
                    description: 'Customer accounts registered on the storefront will appear here.',
                }}
            />
        </div>
    );
}

export default function Index(props: CustomersIndexProps) {
    return (
        <AdminShell
            title="Customers Directory"
            subtitle="Manage customer accounts, inspect order history, wallet balances, loyalty points, and block status."
        >
            <Head title="Customers" />
            <CustomersIndexContent {...props} />
        </AdminShell>
    );
}
