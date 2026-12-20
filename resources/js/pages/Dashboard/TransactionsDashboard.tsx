import { Head } from '@inertiajs/react';
import { DollarSign, Landmark, Wallet } from 'lucide-react';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';

interface TransactionsDashboardProps {
    wallet: {
        total_commission_earning?: number;
        digital_received?: number;
        manual_received?: number;
        delivery_charge?: number;
    } | null;
    pendingWithdraws: number;
    recentTransactions: Array<{
        id: number;
        order_id: number;
        order_amount: number;
        store_amount: number;
        admin_commission: number;
        dm_commission: number;
        received_by: string;
    }>;
}

export default function TransactionsDashboard({ wallet, pendingWithdraws, recentTransactions }: TransactionsDashboardProps) {
    return (
        <AdminShell title="Finance & Settlements" subtitle="Platform commission ledger, cash collection & payouts.">
            <Head title="Finance Dashboard" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Commission Earning</p>
                        <DollarSign className="h-5 w-5 text-teal-700" />
                    </div>
                    <p className="mt-2 text-2xl font-bold tabular-nums">{formatCurrency(wallet?.total_commission_earning)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Digital Received</p>
                        <Landmark className="h-5 w-5 text-sky-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold tabular-nums">{formatCurrency(wallet?.digital_received)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">Manual / Cash Received</p>
                        <Wallet className="h-5 w-5 text-emerald-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold tabular-nums">{formatCurrency(wallet?.manual_received)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <p className="text-xs text-slate-500">Pending Withdraw Requests</p>
                    <p className="mt-2 text-2xl font-bold tabular-nums text-amber-600">{pendingWithdraws}</p>
                </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="text-sm font-semibold text-slate-900">Recent Order Transactions</h2>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="px-4 py-3 text-left">Order ID</th>
                                <th className="px-4 py-3 text-left">Received By</th>
                                <th className="px-4 py-3 text-right">Order Amount</th>
                                <th className="px-4 py-3 text-right">Store Net</th>
                                <th className="px-4 py-3 text-right">Admin Comm</th>
                                <th className="px-4 py-3 text-right">DM Share</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {recentTransactions.map((tx) => (
                                <tr key={tx.id}>
                                    <td className="px-4 py-3 font-semibold text-slate-900">#{tx.order_id}</td>
                                    <td className="px-4 py-3 uppercase text-xs text-slate-600">{tx.received_by}</td>
                                    <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(tx.order_amount)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(tx.store_amount)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums text-teal-700 font-medium">{formatCurrency(tx.admin_commission)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(tx.dm_commission)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </AdminShell>
    );
}
