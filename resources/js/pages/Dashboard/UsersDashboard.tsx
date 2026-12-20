import { Head, Link } from '@inertiajs/react';
import { Truck, UserCheck, Users } from 'lucide-react';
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
    return (
        <AdminShell title="Users Overview" subtitle="Customers, Loyalty, and Panel-Managed Deliverymen.">
            <Head title="Users Overview" />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-500">Total Customers</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">{metrics.total_customers}</p>
                    </div>
                    <Users className="h-8 w-8 text-teal-700" />
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-500">Active Customers</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{metrics.active_customers}</p>
                    </div>
                    <UserCheck className="h-8 w-8 text-emerald-600" />
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-500">Approved Deliverymen</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">{metrics.total_deliverymen}</p>
                    </div>
                    <Truck className="h-8 w-8 text-sky-600" />
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex items-center justify-between">
                    <div>
                        <p className="text-xs text-slate-500">Online Deliverymen</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-700">{metrics.online_deliverymen}</p>
                    </div>
                    <Truck className="h-8 w-8 text-emerald-600" />
                </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
                    <h2 className="text-sm font-semibold text-slate-900">Recent Customers</h2>
                    <Link href="/admin/users/customer/list" className="text-xs font-medium text-teal-700 hover:underline">
                        View All Customers →
                    </Link>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-sm">
                        <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                            <tr>
                                <th className="px-4 py-3 text-left">Customer</th>
                                <th className="px-4 py-3 text-left">Phone</th>
                                <th className="px-4 py-3 text-right">Wallet</th>
                                <th className="px-4 py-3 text-right">Loyalty Points</th>
                                <th className="px-4 py-3 text-left">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                            {recentCustomers.map((c) => (
                                <tr key={c.id} className="hover:bg-slate-50">
                                    <td className="px-4 py-3">
                                        <p className="font-medium text-slate-900">
                                            {c.f_name} {c.l_name}
                                        </p>
                                        <p className="text-xs text-slate-500">{c.email}</p>
                                    </td>
                                    <td className="px-4 py-3 text-slate-600">{c.phone}</td>
                                    <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(c.wallet_balance)}</td>
                                    <td className="px-4 py-3 text-right tabular-nums">{c.loyalty_point}</td>
                                    <td className="px-4 py-3">
                                        <StatusBadge status={c.status ? 'online' : 'offline'} label={c.status ? 'Active' : 'Blocked'} />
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
