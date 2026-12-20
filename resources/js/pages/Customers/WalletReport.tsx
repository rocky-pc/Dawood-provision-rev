import { Head, Link, router } from '@inertiajs/react';
import { ArrowDownLeft, ArrowUpRight, Download, Gift, Wallet } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface WalletTxRow {
    id: number;
    user_id: number;
    transaction_id: string;
    credit: number;
    debit: number;
    admin_bonus: number;
    balance: number;
    transaction_type: string;
    reference?: string | null;
    created_at?: string | null;
    user?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
}

interface WalletReportProps {
    transactions: Paginated<WalletTxRow>;
    summary?: {
        total_credit?: number;
        total_debit?: number;
        add_fund_by_admin?: number;
        add_fund_bonus?: number;
        order_refund?: number;
        loyalty_point?: number;
        referrer?: number;
    };
    data?: {
        total_credit?: number;
        total_debit?: number;
        total_admin_bonus?: number;
    };
    filters?: {
        search?: string;
        from?: string;
        to?: string;
        transaction_type?: string;
    };
}

function WalletReportContent({ transactions, summary, data, filters }: WalletReportProps) {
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
            '/admin/users/customer/wallet/report',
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

    const columns: ColumnDef<WalletTxRow>[] = [
        {
            id: 'tx_id',
            header: 'Transaction ID',
            accessor: (t) => <span className="font-mono text-xs text-slate-800">{t.transaction_id}</span>,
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
            header: 'Credit',
            align: 'right',
            accessor: (t) =>
                t.credit > 0 ? (
                    <span className="tabular-nums font-semibold text-emerald-700">+{formatCurrency(t.credit)}</span>
                ) : (
                    <span className="text-slate-400">—</span>
                ),
        },
        {
            id: 'debit',
            header: 'Debit',
            align: 'right',
            accessor: (t) =>
                t.debit > 0 ? (
                    <span className="tabular-nums font-semibold text-rose-600">-{formatCurrency(t.debit)}</span>
                ) : (
                    <span className="text-slate-400">—</span>
                ),
        },
        {
            id: 'admin_bonus',
            header: 'Admin Bonus',
            align: 'right',
            accessor: (t) => <span className="tabular-nums text-amber-700">{formatCurrency(t.admin_bonus)}</span>,
        },
        {
            id: 'balance',
            header: 'Balance',
            align: 'right',
            accessor: (t) => <span className="tabular-nums font-semibold text-slate-900">{formatCurrency(t.balance)}</span>,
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

    const exportHref = `/admin/users/customer/wallet/export/xlsx?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&transaction_type=${encodeURIComponent(txType)}&search=${encodeURIComponent(search)}`;

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Wallet Credits</span>
                        <ArrowDownLeft className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
                        {formatCurrency(totals?.total_credit ?? 0)}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Wallet Debits</span>
                        <ArrowUpRight className="h-4 w-4 text-rose-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-rose-600 tabular-nums">
                        {formatCurrency(totals?.total_debit ?? 0)}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Admin Top-Ups / Bonuses</span>
                        <Gift className="h-4 w-4 text-amber-500" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {formatCurrency(summary?.add_fund_by_admin ?? data?.total_admin_bonus ?? 0)}
                    </p>
                </div>
            </div>

            <DataTable
                columns={columns}
                data={transactions.data}
                search={{
                    value: search,
                    placeholder: 'Search transaction ID, customer, reference...',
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
                            <option value="add_fund_by_admin">Added by Admin</option>
                            <option value="add_fund">Customer Top-Up</option>
                            <option value="order_place">Order Payment</option>
                            <option value="order_refund">Order Refund</option>
                            <option value="loyalty_point">Loyalty Conversion</option>
                            <option value="referrer">Referral Bonus</option>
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
                    icon: <Wallet className="h-8 w-8" />,
                    title: 'No wallet transactions found',
                    description: 'Customer wallet top-ups, order payments, and refunds will appear here.',
                }}
            />
        </div>
    );
}

export default function WalletReport(props: WalletReportProps) {
    return (
        <AdminShell
            title="Customer Wallet Report"
            subtitle="Audit all customer wallet credits, debits, bonuses, and export ledger history."
        >
            <Head title="Wallet Report" />
            <WalletReportContent {...props} />
        </AdminShell>
    );
}
