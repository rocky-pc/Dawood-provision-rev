import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, CreditCard, Download } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface ProTxRow {
    id: number;
    user_id: number;
    transaction_reference: string;
    plan_name: string;
    plan_type: string;
    amount: number;
    payment_method?: string | null;
    payment_status?: string | null;
    paid_at?: string | null;
    created_at?: string | null;
    user?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
}

interface ProTransactionsProps {
    transactions: Paginated<ProTxRow>;
    filters?: {
        search?: string;
        payment_status?: string;
    };
}

function TransactionsContent({ transactions, filters }: ProTransactionsProps) {
    const [search, setSearch] = useState(filters?.search ?? '');
    const [statusFilter, setStatusFilter] = useState(filters?.payment_status ?? '');

    const applyFilters = (next: { search?: string; payment_status?: string; page?: number }) => {
        router.get(
            '/admin/pro-customer/transactions',
            {
                search: (next.search ?? search) || undefined,
                payment_status: (next.payment_status ?? statusFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<ProTxRow>[] = [
        {
            id: 'ref',
            header: 'Reference',
            accessor: (t) => <span className="font-mono text-xs text-slate-800">{t.transaction_reference}</span>,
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
            id: 'plan',
            header: 'Plan',
            accessor: (t) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{t.plan_name}</p>
                    <p className="capitalize text-slate-500">{t.plan_type.replace(/_/g, ' ')}</p>
                </div>
            ),
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (t) => <span className="tabular-nums font-semibold">{formatCurrency(t.amount)}</span>,
        },
        {
            id: 'method',
            header: 'Method',
            accessor: (t) => <span className="capitalize text-xs text-slate-600">{t.payment_method ?? 'digital'}</span>,
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (t) => <StatusBadge status={t.payment_status ?? 'paid'} />,
        },
        {
            id: 'paid_at',
            header: 'Paid At',
            accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.paid_at ?? t.created_at)}</span>,
        },
    ];

    return (
        <DataTable
            columns={columns}
            data={transactions.data}
            search={{
                value: search,
                placeholder: 'Search reference, customer, plan...',
                onChange: (val) => {
                    setSearch(val);
                    applyFilters({ search: val, page: 1 });
                },
            }}
            toolbarSlot={
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={statusFilter}
                        onChange={(e) => {
                            setStatusFilter(e.target.value);
                            applyFilters({ payment_status: e.target.value, page: 1 });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="">All Payments</option>
                        <option value="paid">Paid</option>
                        <option value="unpaid">Unpaid</option>
                        <option value="failed">Failed</option>
                    </select>
                    <a
                        href={`/admin/pro-customer/transaction/export?search=${encodeURIComponent(search)}`}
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
                icon: <CreditCard className="h-8 w-8" />,
                title: 'No ProCustomer transactions',
                description: 'Membership payments and renewals will appear here.',
            }}
        />
    );
}

export default function Transactions(props: ProTransactionsProps) {
    return (
        <AdminShell
            title="ProCustomer Payment Transactions"
            subtitle="Audit membership charges, renewal invoices, and payment methods."
            actions={
                <Link
                    href="/admin/pro-customer/plan"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Plans
                </Link>
            }
        >
            <Head title="ProCustomer Transactions" />
            <TransactionsContent {...props} />
        </AdminShell>
    );
}
