import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';

export default function CollectCashShow({
    transaction,
}: {
    transaction: {
        id: number;
        from_type: string;
        from_id: number;
        current_balance: number;
        amount: number;
        method?: string | null;
        ref?: string | null;
        created_at: string;
    };
}) {
    return (
        <AdminShell
            title={`Cash Collection #${transaction.id}`}
            subtitle="Account transaction receipt"
            actions={
                <Link
                    href="/admin/transactions/account-transaction"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Collect Cash
                </Link>
            }
        >
            <Head title={`Cash Receipt #${transaction.id}`} />
            <div className="rounded-xl border border-slate-200 bg-white p-6 max-w-xl space-y-3 text-sm">
                <div className="flex justify-between">
                    <span className="text-slate-500">Payee Type / ID</span>
                    <span className="font-medium capitalize">
                        {transaction.from_type} #{transaction.from_id}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Amount Collected</span>
                    <span className="font-bold text-teal-700 tabular-nums">{formatCurrency(transaction.amount)}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Balance Before Collection</span>
                    <span className="tabular-nums">{formatCurrency(transaction.current_balance)}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Method / Reference</span>
                    <span>
                        {transaction.method ?? 'Cash'} {transaction.ref ? `(${transaction.ref})` : ''}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Recorded At</span>
                    <span>{formatDateTime(transaction.created_at)}</span>
                </div>
            </div>
        </AdminShell>
    );
}
