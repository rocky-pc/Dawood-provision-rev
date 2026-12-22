import { Head, Link, router } from '@inertiajs/react';
import { ArrowLeft, Download } from 'lucide-react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface DetailRow {
    id: number;
    store?: { id: number; name: string } | null;
    delivery_man?: { id: number; f_name: string; l_name: string } | null;
    disbursement_amount: number;
    status: string;
    payment_method?: { method_name: string } | null;
}

export default function DisbursementView({
    type,
    disbursement,
    details,
    payoutSummary,
}: {
    type: 'store' | 'dm';
    disbursement: { id: number; title?: string; total_amount: number; status: string; created_at: string };
    details: Paginated<DetailRow>;
    payoutSummary?: { total_amount?: number; completed?: number; pending?: number; canceled?: number };
}) {
    const basePrefix = type === 'store' ? '/admin/transactions/store-disbursement' : '/admin/transactions/dm-disbursement';
    const backHref = `${basePrefix}/list`;

    const changeStatus = (detailId: number, status: 'pending' | 'completed' | 'canceled') => {
        router.post(`${basePrefix}/change-status/${detailId}/${status}`, { status }, { preserveScroll: true });
    };

    const columns: ColumnDef<DetailRow>[] = [
        { id: 'id', header: 'Detail #', accessor: (r) => <span className="tabular-nums font-medium">#{r.id}</span> },
        {
            id: 'payee',
            header: type === 'store' ? 'Store' : 'Deliveryman',
            accessor: (r) =>
                type === 'store'
                    ? (r.store?.name ?? '—')
                    : r.delivery_man
                      ? `${r.delivery_man.f_name} ${r.delivery_man.l_name}`
                      : '—',
        },
        {
            id: 'method',
            header: 'Method',
            accessor: (r) => r.payment_method?.method_name ?? 'Default',
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (r) => <span className="tabular-nums font-semibold">{formatCurrency(r.disbursement_amount)}</span>,
        },
        { id: 'status', header: 'Status', accessor: (r) => <StatusBadge status={r.status} /> },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5 text-xs">
                    {(['pending', 'completed', 'canceled'] as const).map((st) => (
                        <button
                            key={st}
                            type="button"
                            disabled={r.status === st}
                            onClick={() => changeStatus(r.id, st)}
                            className="rounded border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 capitalize"
                        >
                            {st}
                        </button>
                    ))}
                </div>
            ),
        },
    ];

    return (
        <AdminShell
            title={`Disbursement Batch #${disbursement.id}`}
            subtitle={`${disbursement.title ?? 'Payout Batch'} · Created ${formatDateTime(disbursement.created_at)}`}
            actions={
                <div className="flex items-center gap-2">
                    <Link
                        href={backHref}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back to Batches
                    </Link>
                    <a
                        href={`${basePrefix}/export/${disbursement.id}/xlsx`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                </div>
            }
        >
            <Head title={`Disbursement #${disbursement.id}`} />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs text-slate-500">Batch Total</p>
                    <p className="mt-1 text-xl font-bold tabular-nums">{formatCurrency(disbursement.total_amount)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs text-slate-500">Completed</p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">{formatCurrency(payoutSummary?.completed ?? 0)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs text-slate-500">Pending</p>
                    <p className="mt-1 text-xl font-bold tabular-nums text-amber-600">{formatCurrency(payoutSummary?.pending ?? 0)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                    <p className="text-xs text-slate-500">Batch Status</p>
                    <div className="mt-1.5">
                        <StatusBadge status={disbursement.status} />
                    </div>
                </div>
            </div>

            <DataTable
                columns={columns}
                data={details.data}
                pagination={{
                    currentPage: details.current_page,
                    perPage: details.per_page,
                    total: details.total,
                    lastPage: details.last_page,
                    onPageChange: (p) => router.get(`${basePrefix}/details/${disbursement.id}`, { page: p }, { preserveState: true }),
                }}
            />
        </AdminShell>
    );
}
