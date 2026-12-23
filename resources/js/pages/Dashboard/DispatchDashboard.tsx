import { Head, Link } from '@inertiajs/react';
import { ArrowRight, MapPinned, Truck } from 'lucide-react';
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
        <AdminShell
            title="Live Dispatch Overview"
            subtitle="Real-time order queue & panel-managed delivery fleet availability"
            pageIcon={<MapPinned className="h-5 w-5" />}
        >
            <Head title="Dispatch Overview" />

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
                <div className="mdb-card overflow-hidden lg:col-span-2">
                    <div className="mdb-card__head">
                        <div className="mdb-card__heading">
                            <span className="mdb-card__heading-icon mdb-tone--blue">
                                <MapPinned className="h-4 w-4" />
                            </span>
                            <h2 className="mdb-card__title">Active Orders Queue ({activeOrders.length})</h2>
                        </div>
                        <Link
                            href="/admin/order/list/all"
                            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#107980] hover:underline"
                        >
                            Open Orders <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full text-sm">
                            <thead className="bg-[#f6f9fa] text-[11.5px] font-semibold uppercase tracking-wider text-[#6b7a8d] shadow-[inset_0_-1px_0_#e4eaee]">
                                <tr>
                                    <th className="px-5 py-3.5 text-left">Order</th>
                                    <th className="px-4 py-3.5 text-left">Store</th>
                                    <th className="px-4 py-3.5 text-left">Assigned DM</th>
                                    <th className="px-4 py-3.5 text-right">Amount</th>
                                    <th className="px-5 py-3.5 text-left">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#eef2f5]">
                                {activeOrders.map((o) => (
                                    <tr key={o.id} className="hover:bg-[#107980]/[0.04]">
                                        <td className="px-5 py-3 font-semibold text-[#107980]">
                                            <Link href={`/admin/order/details/${o.id}`}>#{o.id}</Link>
                                        </td>
                                        <td className="px-4 py-3 text-[#334257]">{o.store?.name ?? '—'}</td>
                                        <td className="px-4 py-3 text-[#4f5a54]">
                                            {o.delivery_man ? `${o.delivery_man.f_name} ${o.delivery_man.l_name}` : 'Unassigned'}
                                        </td>
                                        <td className="px-4 py-3 text-right tabular-nums text-[#334257]">
                                            {formatCurrency(o.order_amount)}
                                        </td>
                                        <td className="px-5 py-3">
                                            <StatusBadge status={o.order_status} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

                <div className="mdb-card overflow-hidden">
                    <div className="mdb-card__head">
                        <div className="mdb-card__heading">
                            <span className="mdb-card__heading-icon mdb-tone--green">
                                <Truck className="h-4 w-4" />
                            </span>
                            <h2 className="mdb-card__title">Panel Fleet (Cap: {dmMaxOrders})</h2>
                        </div>
                        <Link
                            href="/admin/users/delivery-man/list"
                            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#107980] hover:underline"
                        >
                            Manage <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                    </div>
                    <div className="divide-y divide-[#eef2f5]">
                        {deliveryMen.map((dm) => (
                            <div key={dm.id} className="flex items-center justify-between px-5 py-3 hover:bg-[#f7f9fb]">
                                <div>
                                    <p className="text-sm font-semibold text-[#334257]">
                                        {dm.f_name} {dm.l_name}
                                    </p>
                                    <p className="text-xs text-[#7a879b]">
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
