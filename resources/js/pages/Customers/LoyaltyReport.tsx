import { Head, Link, router } from '@inertiajs/react';
import { Award, Download, TrendingDown, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface LoyaltyTxRow {
    id: number;
    user_id: number;
    transaction_id: string;
    credit: number;
    debit: number;
    balance: number;
    transaction_type: string;
    reference?: string | null;
    created_at?: string | null;
    user?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
}

interface LoyaltyReportProps {
    transactions: Paginated<LoyaltyTxRow>;
    summary?: {
        total_credit?: number;
        total_debit?: number;
        balance?: number;
    };
    data?: {
        total_credit?: number;
        total_debit?: number;
        net_balance?: number;
    };
    filters?: {
        search?: string;
        from?: string;
        to?: string;
        transaction_type?: string;
    };
}

function LoyaltyReportContent({ transactions, summary, data, filters }: LoyaltyReportProps) {
    const totals = summary ?? data;
    const [search, setSearch] = useState(filters?.search ?? '');
    const [from, setFrom] = useState(filters?.from ?? '');
    const [to, setTo] = useState(filters?.to ?? '');
    const [txType, setTxType] = useState(filters?.transaction_type ?? '');

    const applyFilters = (next: {
        search?: string;
        from?: string;
        to?: string;
        transaction_type?: string;
        page?: number;
    }) => {
        router.get(
            '/admin/users/customer/loyalty-point/report',
            {
                search: (next.search ?? search) || undefined,
                from: (next.from ?? from) || undefined,
                to: (next.to ?? to) || undefined,
                transaction_type: (next.transaction_type ?? txType) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<LoyaltyTxRow>[] = [
        {
            id: 'tx_id',
            header: 'Transaction ID',
            accessor: (t) => <span className="font-mono text-xs">{t.transaction_id}</span>,
        },
        {
            id: 'customer',
            header: 'Customer',
            accessor: (t) => (
                <Link
                    href={`/admin/users/customer/view/${t.user_id}`}
                    className="font-semibold text-teal-700 hover:underline"
                >
                    {t.user ? `${t.user.f_name ?? ''} ${t.user.l_name ?? ''}`.trim() : `Customer #${t.user_id}`}
                </Link>
            ),
        },
        {
            id: 'credit',
            header: 'Points Earned',
            align: 'right',
            accessor: (t) =>
                t.credit > 0 ? (
                    <span className="tabular-nums font-semibold text-emerald-700">+{t.credit.toFixed(0)}</span>
                ) : (
                    <span className="text-slate-400">—</span>
                ),
        },
        {
            id: 'debit',
            header: 'Points Redeemed',
            align: 'right',
            accessor: (t) =>
                t.debit > 0 ? (
                    <span className="tabular-nums font-semibold text-rose-600">-{t.debit.toFixed(0)}</span>
                ) : (
                    <span className="text-slate-400">—</span>
                ),
        },
        {
            id: 'balance',
            header: 'Balance',
            align: 'right',
            accessor: (t) => <span className="tabular-nums font-semibold text-slate-900">{t.balance.toFixed(0)} pts</span>,
        },
        {
            id: 'type',
            header: 'Type & Reference',
            accessor: (t) => (
                <div className="text-xs">
                    <span className="inline-block rounded bg-slate-100 px-2 py-0.5 font-medium capitalize text-slate-700">
                        {t.transaction_type.replace(/_/g, ' ')}
                    </span>
                    {t.reference && <p className="mt-0.5 text-slate-500">{t.reference}</p>}
                </div>
            ),
        },
        {
            id: 'created_at',
            header: 'Timestamp',
            accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.created_at)}</span>,
        },
    ];

    const exportHref = `/admin/users/customer/loyalty-point/export/xlsx?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&transaction_type=${encodeURIComponent(txType)}&search=${encodeURIComponent(search)}`;

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Points Earned</span>
                        <TrendingUp className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                        {Number(totals?.total_credit ?? 0).toFixed(0)} pts
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Points Converted</span>
                        <TrendingDown className="h-4 w-4 text-rose-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-rose-600 tabular-nums">
                        {Number(totals?.total_debit ?? 0).toFixed(0)} pts
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Active Points Outstanding</span>
                        <Award className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {Number(summary?.balance ?? data?.net_balance ?? (totals?.total_credit ?? 0) - (totals?.total_debit ?? 0)).toFixed(0)} pts
                    </p>
                </div>
            </div>

            <DataTable
                columns={columns}
                data={transactions.data}
                search={{
                    value: search,
                    placeholder: 'Search customer, transaction ID...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="date"
                            value={from}
                            onChange={(e) => {
                                setFrom(e.target.value);
                                applyFilters({ from: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <input
                            type="date"
                            value={to}
                            onChange={(e) => {
                                setTo(e.target.value);
                                applyFilters({ to: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        />
                        <select
                            value={txType}
                            onChange={(e) => {
                                setTxType(e.target.value);
                                applyFilters({ transaction_type: e.target.value, page: 1 });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Types</option>
                            <option value="order_place">Earned on Order</option>
                            <option value="point_to_wallet">Converted to Wallet</option>
                        </select>
                        <a
                            href={exportHref}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={{
                    currentPage: transactions.current_page,
                    perPage: transactions.per_page,
                    total: transactions.total,
                    lastPage: transactions.last_page,
                    onPageChange: (p) => applyFilters({ page: p }),
                }}
                emptyState={{
                    icon: <Award className="h-8 w-8" />,
                    title: 'No loyalty point transactions',
                    description: 'Customer loyalty point earnings and wallet conversions will appear here.',
                }}
            />
        </div>
    );
}

export default function LoyaltyReport(props: LoyaltyReportProps) {
    return (
        <AdminShell
            title="Customer Loyalty Points Report"
            subtitle="Track customer loyalty point accruals, wallet conversions, and export ledger records."
        >
            <Head title="Loyalty Points Report" />
            <LoyaltyReportContent {...props} />
        </AdminShell>
    );
}
