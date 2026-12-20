import { Head, Link } from '@inertiajs/react';
import { ArrowLeft, CreditCard, Download, FileText, Store as StoreIcon, Users } from 'lucide-react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface PackageDetail {
    id: number;
    package_name: string;
    price: number;
    validity: number;
    max_order: string;
    max_product: string;
    status: boolean;
    module_type?: string | null;
    text?: string | null;
}

interface SubTxRow {
    id: number;
    store_id: number;
    paid_amount: number;
    payment_method?: string | null;
    payment_status?: string | null;
    plan_type?: string | null;
    is_trial?: boolean;
    reference?: string | null;
    created_at?: string | null;
    store?: { id: number; name: string; phone?: string | null; email?: string | null } | null;
}

interface PackageShowProps {
    package: PackageDetail;
    transactions: Paginated<SubTxRow> | SubTxRow[];
    overview?: {
        total_subscribers?: number;
        active_subscribers?: number;
        total_transactions?: number;
        total_revenue?: number;
    };
}

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function PackageShowContent({ package: pkg, transactions, overview }: PackageShowProps) {
    const txRows = unwrapRows(transactions);

    const txCols: ColumnDef<SubTxRow>[] = [
        { id: 'id', header: 'Tx #', accessor: (t) => <span className="font-mono text-xs">#{t.id}</span> },
        {
            id: 'store',
            header: 'Store',
            accessor: (t) => (
                <Link href={`/admin/store/view/${t.store_id}`} className="font-medium text-teal-700 hover:underline">
                    {t.store?.name ?? `Store #${t.store_id}`}
                </Link>
            ),
        },
        {
            id: 'plan_type',
            header: 'Plan Type',
            accessor: (t) => (
                <div className="flex items-center gap-1.5 text-xs">
                    <span className="capitalize text-slate-700">{t.plan_type ?? 'new'}</span>
                    {t.is_trial && (
                        <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">Trial</span>
                    )}
                </div>
            ),
        },
        {
            id: 'paid_amount',
            header: 'Paid',
            align: 'right',
            accessor: (t) => <span className="tabular-nums font-semibold">{formatCurrency(t.paid_amount)}</span>,
        },
        {
            id: 'method',
            header: 'Method',
            accessor: (t) => <span className="capitalize text-xs text-slate-700">{t.payment_method ?? 'wallet'}</span>,
        },
        {
            id: 'status',
            header: 'Payment',
            accessor: (t) => <StatusBadge status={t.payment_status ?? 'paid'} />,
        },
        {
            id: 'date',
            header: 'Date',
            accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.created_at)}</span>,
        },
        {
            id: 'invoice',
            header: 'Invoice',
            align: 'right',
            accessor: (t) => (
                <div className="inline-flex items-center gap-1.5">
                    <a
                        href={`/admin/business-settings/subscription/invoice/${t.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                    >
                        <FileText className="h-3.5 w-3.5" />
                        View PDF
                    </a>
                    <a
                        href={`/admin/business-settings/subscription/invoice/${t.id}?download=1`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Download PDF Invoice"
                    >
                        <Download className="h-3.5 w-3.5" />
                    </a>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Overview Header */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Plan Price</span>
                        <CreditCard className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{formatCurrency(pkg.price)}</p>
                    <p className="mt-1 text-xs text-slate-500">{pkg.validity} days validity</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Subscribers</span>
                        <Users className="h-4 w-4 text-sky-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {overview?.total_subscribers ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">Active right now: {overview?.active_subscribers ?? 0}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Package Revenue</span>
                        <StoreIcon className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {formatCurrency(overview?.total_revenue ?? 0)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                        Transactions: {overview?.total_transactions ?? txRows.length}
                    </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <p className="text-xs text-slate-500">Limits & Status</p>
                    <div className="mt-2 flex items-center gap-2">
                        <StatusBadge status={pkg.status ? 'approved' : 'denied'} label={pkg.status ? 'Active' : 'Inactive'} />
                        <span className="text-xs capitalize text-slate-600">{pkg.module_type ?? 'all'}</span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                        Orders: {pkg.max_order} · Products: {pkg.max_product}
                    </p>
                </div>
            </div>

            <DataTable
                columns={txCols}
                data={txRows}
                emptyState={{ icon: <CreditCard className="h-8 w-8" />, title: 'No package transactions recorded' }}
            />
        </div>
    );
}

export default function PackageShow(props: PackageShowProps) {
    return (
        <AdminShell
            title={`${props.package.package_name} — Subscription Package`}
            subtitle="Inspect subscribed stores, renewal metrics, billing transactions, and downloadable PDF invoices."
            actions={
                <Link
                    href="/admin/business-settings/subscription/subscription-package"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Packages
                </Link>
            }
        >
            <Head title={`${props.package.package_name} - Package`} />
            <PackageShowContent {...props} />
        </AdminShell>
    );
}
