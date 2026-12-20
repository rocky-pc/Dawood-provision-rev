import { Head, Link } from '@inertiajs/react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';

interface DispatchProps {
    activeOrders: Array<{
        id: number;
        order_status: string;
        order_amount: number;
        store?: { id: number; name: string } | null;
        customer?: { id: number; f_name: string; l_name: string } | null;
        delivery_man?: { id: number; f_name: string; l_name: string } | null;
    }>;
    deliveryMen: Array<{
        id: number;
        f_name: string;
        l_name: string;
        phone: string;
        active: boolean;
        current_orders: number;
        assigned_order_count: number;
    }>;
    dmMaxOrders: number;
}

export default function DispatchDashboard({ activeOrders, deliveryMen, dmMaxOrders }: DispatchProps) {
    return (
        <AdminShell title="Live Dispatch Overview" subtitle="Real-time order queue & panel-managed delivery fleet availability.">
            <Head title="Dispatch Overview" />

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-slate-900">Active Orders Queue ({activeOrders.length})</h2>
                        <Link href="/admin/order/list/all" className="text-xs font-medium text-teal-700 hover:underline">
                            Open Orders →
                        </Link>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-slate-200 text-sm">
                            <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                                <tr>
                                    <th className="px-4 py-3 text-left">Order</th>
                                    <th className="px-4 py-3 text-left">Store</th>
                                    <th className="px-4 py-3 text-left">Assigned DM</th>
                                    <th className="px-4 py-3 text-right">Amount</th>
                                    <th className="px-4 py-3 text-left">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {activeOrders.map((o) => (
                                    <tr key={o.id} className="hover:bg-slate-50">
                                        <td className="px-4 py-3 font-semibold text-teal-700">
                                            <Link href={`/admin/order/details/${o.id}`}>#{o.id}</Link>
                                        </td>
                                        <td className="px-4 py-3 text-slate-700">{o.store?.name ?? '—'}</td>
                                        <td className="px-4 py-3 text-slate-700">
                                            {o.delivery_man ? `${o.delivery_man.f_name} ${o.delivery_man.l_name}` : 'Unassigned'}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums">{formatCurrency(o.order_amount)}</td>
                                        <td className="px-4 py-3">
                                            <StatusBadge status={o.order_status} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-slate-900">Panel Fleet (Cap: {dmMaxOrders})</h2>
                        <Link href="/admin/users/delivery-man/list" className="text-xs font-medium text-teal-700 hover:underline">
                            Manage →
                        </Link>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {deliveryMen.map((dm) => (
                            <div key={dm.id} className="px-4 py-3 flex items-center justify-between">
                                <div>
                                    <p className="text-sm font-medium text-slate-900">
                                        {dm.f_name} {dm.l_name}
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {dm.phone} · Active orders: {dm.current_orders}/{dmMaxOrders}
                                    </p>
                                </div>
                                <StatusBadge status={dm.active ? 'online' : 'offline'} />
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </AdminShell>
    );
}
