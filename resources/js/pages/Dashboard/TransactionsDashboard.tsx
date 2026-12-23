import { Head } from '@inertiajs/react';
import { Coins, DollarSign, Landmark, Receipt, Wallet } from 'lucide-react';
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
        <AdminShell
            title="Finance & Settlements"
            subtitle="Platform commission ledger, cash collection & payouts"
            pageIcon={<Coins className="h-5 w-5" />}
        >
            <Head title="Finance Dashboard" />

            <div className="mdb-kpis">
                <div className="mdb-kpi mdb-tone--teal">
                    <div className="mb-2 flex items-center justify-between">
                        <span className="mdb-kpi__icon">
                            <DollarSign className="h-5 w-5" />
                        </span>
                    </div>
                    <span className="text-[13px] font-medium text-[#7a879b]">Commission Earning</span>
                    <span className="text-[26px] font-bold text-[#334257] tabular-nums">
                        {formatCurrency(wallet?.total_commission_earning)}
                    </span>
                </div>

                <div className="mdb-kpi mdb-tone--blue">
                    <div className="mb-2 flex items-center justify-between">
                        <span className="mdb-kpi__icon">
                            <Landmark className="h-5 w-5" />
                        </span>
                    </div>
                    <span className="text-[13px] font-medium text-[#7a879b]">Digital Received</span>
                    <span className="text-[26px] font-bold text-[#334257] tabular-nums">
                        {formatCurrency(wallet?.digital_received)}
                    </span>
                </div>

                <div className="mdb-kpi mdb-tone--green">
                    <div className="mb-2 flex items-center justify-between">
                        <span className="mdb-kpi__icon">
                            <Wallet className="h-5 w-5" />
                        </span>
                    </div>
                    <span className="text-[13px] font-medium text-[#7a879b]">Manual / Cash Received</span>
                    <span className="text-[26px] font-bold text-[#334257] tabular-nums">
                        {formatCurrency(wallet?.manual_received)}
                    </span>
                </div>

                <div className="mdb-kpi mdb-tone--amber">
                    <div className="mb-2 flex items-center justify-between">
                        <span className="mdb-kpi__icon">
                            <Receipt className="h-5 w-5" />
                        </span>
                    </div>
                    <span className="text-[13px] font-medium text-[#7a879b]">Pending Withdraw Requests</span>
                    <span className="text-[26px] font-bold text-[#334257] tabular-nums">{pendingWithdraws}</span>
                </div>
            </div>

            <div className="mdb-card overflow-hidden">
                <div className="mdb-card__head">
                    <div className="mdb-card__heading">
                        <span className="mdb-card__heading-icon mdb-tone--teal">
                            <Receipt className="h-4 w-4" />
                        </span>
                        <h2 className="mdb-card__title">Recent Order Transactions</h2>
                    </div>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-[#f6f9fa] text-[11.5px] font-semibold uppercase tracking-wider text-[#6b7a8d] shadow-[inset_0_-1px_0_#e4eaee]">
                            <tr>
                                <th className="px-5 py-3.5 text-left">Order ID</th>
                                <th className="px-4 py-3.5 text-left">Received By</th>
                                <th className="px-4 py-3.5 text-right">Order Amount</th>
                                <th className="px-4 py-3.5 text-right">Store Net</th>
                                <th className="px-4 py-3.5 text-right">Admin Comm</th>
                                <th className="px-5 py-3.5 text-right">DM Share</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef2f5]">
                            {recentTransactions.map((tx) => (
                                <tr key={tx.id} className="hover:bg-[#107980]/[0.04]">
                                    <td className="px-5 py-3 font-semibold text-[#334257]">#{tx.order_id}</td>
                                    <td className="px-4 py-3 text-xs uppercase text-[#7a879b]">{tx.received_by}</td>
                                    <td className="px-4 py-3 text-right tabular-nums text-[#334257]">{formatCurrency(tx.order_amount)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums text-[#334257]">{formatCurrency(tx.store_amount)}</td>
                                    <td className="px-4 py-3 text-right font-semibold text-[#107980] tabular-nums">
                                        {formatCurrency(tx.admin_commission)}
                                    </td>
                                    <td className="px-5 py-3 text-right tabular-nums text-[#334257]">{formatCurrency(tx.dm_commission)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </AdminShell>
    );
}
