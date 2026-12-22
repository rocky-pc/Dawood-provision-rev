import { Head, Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';

export default function PayDmEarningShow({
    earning,
}: {
    earning: {
        id: number;
        delivery_man_id: number;
        delivery_man?: { f_name: string; l_name: string; phone: string } | null;
        amount: number;
        method?: string | null;
        ref?: string | null;
        created_at: string;
    };
}) {
    return (
        <AdminShell
            title={`DM Payout #${earning.id}`}
            subtitle="Deliveryman earning disbursement receipt"
            actions={
                <Link
                    href="/admin/transactions/provide-deliveryman-earnings"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Pay DM Earnings
                </Link>
            }
        >
            <Head title={`DM Payout #${earning.id}`} />
            <div className="rounded-xl border border-slate-200 bg-white p-6 max-w-xl space-y-3 text-sm">
                <div className="flex justify-between">
                    <span className="text-slate-500">Deliveryman</span>
                    <span className="font-medium">
                        {earning.delivery_man ? `${earning.delivery_man.f_name} ${earning.delivery_man.l_name}` : `#${earning.delivery_man_id}`}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Amount Paid</span>
                    <span className="font-bold text-teal-700 tabular-nums">{formatCurrency(earning.amount)}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Method / Reference</span>
                    <span>
                        {earning.method ?? 'Cash'} {earning.ref ? `(${earning.ref})` : ''}
                    </span>
                </div>
                <div className="flex justify-between">
                    <span className="text-slate-500">Paid At</span>
                    <span>{formatDateTime(earning.created_at)}</span>
                </div>
            </div>
        </AdminShell>
    );
}
