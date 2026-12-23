import { Head, Link } from '@inertiajs/react';
import { ArrowRight, Truck, UserCheck, Users } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';

interface UsersDashboardProps {
    metrics: {
        total_customers: number;
        active_customers: number;
        total_deliverymen: number;
        online_deliverymen: number;
    };
    recentCustomers: Array<{
        id: number;
        f_name: string | null;
        l_name: string | null;
        email: string | null;
        phone: string | null;
        wallet_balance: number;
        loyalty_point: number;
        status: boolean;
    }>;
}

export default function UsersDashboard({ metrics, recentCustomers }: UsersDashboardProps) {
    const cards = [
        { label: 'Total Customers', value: metrics.total_customers, tone: 'teal', icon: Users },
        { label: 'Active Customers', value: metrics.active_customers, tone: 'green', icon: UserCheck },
        { label: 'Approved Deliverymen', value: metrics.total_deliverymen, tone: 'blue', icon: Truck },
        { label: 'Online Deliverymen', value: metrics.online_deliverymen, tone: 'violet', icon: Truck },
    ];

    return (
        <AdminShell
            title="Users Overview"
            subtitle="Customers, Loyalty, and Panel-Managed Deliverymen"
            pageIcon={<Users className="h-5 w-5" />}
        >
            <Head title="Users Overview" />

            <div className="mdb-kpis">
                {cards.map((c) => {
                    const Icon = c.icon;
                    return (
                        <div key={c.label} className={`mdb-kpi mdb-tone--${c.tone}`}>
                            <div className="mb-2 flex items-center justify-between">
                                <span className="mdb-kpi__icon">
                                    <Icon className="h-5 w-5" />
                                </span>
                            </div>
                            <span className="text-[13px] font-medium text-[#7a879b]">{c.label}</span>
                            <span className="text-[28px] font-bold leading-tight text-[#334257] tabular-nums">
                                {c.value.toLocaleString()}
                            </span>
                        </div>
                    );
                })}
            </div>

            <div className="mdb-card overflow-hidden">
                <div className="mdb-card__head">
                    <div className="mdb-card__heading">
                        <span className="mdb-card__heading-icon mdb-tone--teal">
                            <Users className="h-4 w-4" />
                        </span>
                        <h2 className="mdb-card__title">Recent Customers</h2>
                    </div>
                    <Link
                        href="/admin/users/customer/list"
                        className="inline-flex items-center gap-1 text-[13px] font-medium text-[#107980] hover:underline"
                    >
                        View all <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full text-sm">
                        <thead className="bg-[#f6f9fa] text-[11.5px] font-semibold uppercase tracking-wider text-[#6b7a8d] shadow-[inset_0_-1px_0_#e4eaee]">
                            <tr>
                                <th className="px-5 py-3.5 text-left">Customer</th>
                                <th className="px-4 py-3.5 text-left">Phone</th>
                                <th className="px-4 py-3.5 text-right">Wallet</th>
                                <th className="px-4 py-3.5 text-right">Loyalty Points</th>
                                <th className="px-5 py-3.5 text-left">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#eef2f5]">
                            {recentCustomers.map((c) => (
                                <tr key={c.id} className="hover:bg-[#107980]/[0.04]">
                                    <td className="px-5 py-3">
                                        <p className="font-semibold text-[#334257]">
                                            {c.f_name} {c.l_name}
                                        </p>
                                        <p className="text-xs text-[#7a879b]">{c.email}</p>
                                    </td>
                                    <td className="px-4 py-3 text-[#4f5a54]">{c.phone}</td>
                                    <td className="px-4 py-3 text-right tabular-nums text-[#334257]">
                                        {formatCurrency(c.wallet_balance)}
                                    </td>
                                    <td className="px-4 py-3 text-right tabular-nums text-[#334257]">
                                        {c.loyalty_point}
                                    </td>
                                    <td className="px-5 py-3">
                                        <StatusBadge status={c.status ? 'active' : 'inactive'} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </AdminShell>
    );
}
