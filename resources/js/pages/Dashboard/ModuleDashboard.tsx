import { Head, Link, router } from '@inertiajs/react';
import {
    Bike,
    CheckCheck,
    CheckCircle2,
    Clock,
    Package,
    PackageCheck,
    RotateCcw,
    Search,
    ShoppingBag,
    Star,
    Store,
    TrendingUp,
    Undo2,
    Users,
    XCircle,
} from 'lucide-react';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';

interface DashboardProps {
    orderStats: Record<string, number>;
    commissionChart: Array<{ label: string; total_sell: number; commission: number; delivery_commission: number }>;
    userOverview: { customers: number; stores: number; delivery_men: number };
    leaderboards: {
        top_selling_items: Array<{ id: number; name: string; price: number; order_count: number; avg_rating: number }>;
        top_stores: Array<{ id: number; name: string; order_count: number; rating: number }>;
        top_delivery_men: Array<{ id: number; f_name: string; l_name: string; phone: string; order_count: number; active: boolean }>;
        top_customers: Array<{ id: number; f_name: string; l_name: string; phone: string; orders_count: number; total_spent: number }>;
    };
    zones: Array<{ id: number; name: string }>;
    filters: { period: string; zone_id: number | null };
}

export default function ModuleDashboard({
    orderStats,
    commissionChart,
    userOverview,
    leaderboards,
    zones,
    filters,
}: DashboardProps) {
    const updateFilter = (key: 'period' | 'zone_id', value: string) => {
        router.get(
            '/admin',
            {
                period: key === 'period' ? value : filters.period,
                zone_id: key === 'zone_id' ? (value || undefined) : (filters.zone_id ?? undefined),
            },
            { preserveState: true, replace: true },
        );
    };

    const kpiCards = [
        { key: 'searching_for_dm', label: 'Searching DM', value: orderStats.searching_for_dm ?? 0, tone: 'text-amber-700 bg-amber-50', icon: Search, href: '/admin/order/list/pending' },
        { key: 'accepted_by_dm', label: 'Accepted by DM', value: orderStats.accepted_by_dm ?? 0, tone: 'text-cyan-700 bg-cyan-50', icon: CheckCircle2, href: '/admin/order/list/accepted' },
        { key: 'preparing_in_rs', label: 'Preparing / Handover', value: orderStats.preparing_in_rs ?? 0, tone: 'text-violet-700 bg-violet-50', icon: Package, href: '/admin/order/list/processing' },
        { key: 'picked_up', label: 'Out for Delivery', value: orderStats.picked_up ?? 0, tone: 'text-orange-700 bg-orange-50', icon: Bike, href: '/admin/order/list/item_on_the_way' },
        { key: 'delivered', label: 'Delivered', value: orderStats.delivered ?? 0, tone: 'text-emerald-700 bg-emerald-50', icon: CheckCheck, href: '/admin/order/list/delivered' },
        { key: 'canceled', label: 'Canceled / Failed', value: orderStats.canceled ?? 0, tone: 'text-rose-700 bg-rose-50', icon: XCircle, href: '/admin/order/list/canceled' },
        { key: 'refund_requested', label: 'Refund Requested', value: orderStats.refund_requested ?? 0, tone: 'text-amber-800 bg-amber-100', icon: RotateCcw, href: '/admin/refund/requested' },
        { key: 'refunded', label: 'Refunded', value: orderStats.refunded ?? 0, tone: 'text-slate-700 bg-slate-100', icon: Undo2, href: '/admin/order/list/refunded' },
        { key: 'new_orders', label: 'New Orders', value: orderStats.new_orders ?? 0, tone: 'text-sky-700 bg-sky-50', icon: Clock, href: '/admin/order/list/pending' },
        { key: 'total_orders', label: 'Total Orders', value: orderStats.total_orders ?? 0, tone: 'text-teal-700 bg-teal-50', icon: PackageCheck, href: '/admin/order/list/all' },
    ];

    const maxSell = Math.max(1, ...commissionChart.map((c) => c.total_sell));
    const totalUsers = Math.max(1, userOverview.customers + userOverview.stores + userOverview.delivery_men);

    return (
        <AdminShell
            title="Module Dashboard"
            subtitle="Live Singapore multi-vendor operations overview"
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={filters.zone_id ?? ''}
                        onChange={(e) => updateFilter('zone_id', e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">All Permitted Zones</option>
                        {zones.map((z) => (
                            <option key={z.id} value={z.id}>
                                {z.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={filters.period}
                        onChange={(e) => updateFilter('period', e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                    >
                        <option value="overall">Overall</option>
                        <option value="this_year">This Year</option>
                        <option value="this_month">This Month</option>
                        <option value="this_week">This Week</option>
                        <option value="today">Today</option>
                    </select>
                </div>
            }
        >
            <Head title="Module Dashboard" />

            {/* 10 Order Status KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {kpiCards.map((card) => {
                    const Icon = card.icon;
                    return (
                        <Link
                            key={card.key}
                            href={card.href}
                            className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-teal-600/40 transition-colors flex items-center justify-between"
                        >
                            <div>
                                <p className="text-xs font-medium text-slate-500">{card.label}</p>
                                <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{card.value}</p>
                            </div>
                            <div className={`h-10 w-10 rounded-lg flex items-center justify-center ${card.tone}`}>
                                <Icon className="h-5 w-5" />
                            </div>
                        </Link>
                    );
                })}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                            <TrendingUp className="h-4 w-4 text-teal-700" />
                            <h2 className="text-sm font-semibold text-slate-900">Sales & Commission Overview</h2>
                        </div>
                        <span className="text-xs text-slate-500">Currency: SGD (S$)</span>
                    </div>
                    <div className="flex items-end gap-2 h-48 pt-4">
                        {commissionChart.map((bar) => {
                            const hPct = Math.max(4, Math.round((bar.total_sell / maxSell) * 100));
                            return (
                                <div key={bar.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                                    <span className="text-[10px] font-medium text-slate-500 tabular-nums truncate">
                                        {bar.total_sell > 0 ? formatCurrency(bar.total_sell) : ''}
                                    </span>
                                    <div className="w-full flex items-end justify-center h-32 bg-slate-50 rounded-md p-1">
                                        <div
                                            style={{ height: `${hPct}%` }}
                                            title={`Sell: ${formatCurrency(bar.total_sell)} | Admin Comm: ${formatCurrency(bar.commission)}`}
                                            className="w-full max-w-[28px] rounded-t bg-teal-700 hover:bg-teal-600 transition-all"
                                        />
                                    </div>
                                    <span className="text-[11px] font-medium text-slate-600">{bar.label}</span>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-center gap-2 mb-4">
                            <Users className="h-4 w-4 text-teal-700" />
                            <h2 className="text-sm font-semibold text-slate-900">Ecosystem Overview</h2>
                        </div>
                        <div className="space-y-3">
                            {[
                                { label: 'Customers', count: userOverview.customers, color: 'bg-teal-600' },
                                { label: 'Stores', count: userOverview.stores, color: 'bg-amber-500' },
                                { label: 'Deliverymen (Panel)', count: userOverview.delivery_men, color: 'bg-sky-600' },
                            ].map((row) => (
                                <div key={row.label}>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="font-medium text-slate-700">{row.label}</span>
                                        <span className="font-semibold text-slate-900 tabular-nums">{row.count}</span>
                                    </div>
                                    <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                                        <div
                                            className={`h-full ${row.color}`}
                                            style={{ width: `${Math.round((row.count / totalUsers) * 100)}%` }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                        Active Panel-Managed Fleet & Store Network
                    </div>
                </div>
            </div>

            {/* Leaderboards */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                        <ShoppingBag className="h-3.5 w-3.5 text-teal-700" /> Top Selling Items
                    </h3>
                    <div className="space-y-2.5">
                        {leaderboards.top_selling_items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800 truncate pr-2">{item.name}</span>
                                <span className="tabular-nums text-slate-500 shrink-0">{item.order_count} sold</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                        <Store className="h-3.5 w-3.5 text-amber-600" /> Top Stores
                    </h3>
                    <div className="space-y-2.5">
                        {leaderboards.top_stores.map((s) => (
                            <div key={s.id} className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800 truncate pr-2">{s.name}</span>
                                <span className="tabular-nums text-slate-500 shrink-0">{s.order_count} orders</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                        <Bike className="h-3.5 w-3.5 text-sky-600" /> Top Deliverymen
                    </h3>
                    <div className="space-y-2.5">
                        {leaderboards.top_delivery_men.map((dm) => (
                            <div key={dm.id} className="flex items-center justify-between text-xs">
                                <span className="font-medium text-slate-800 truncate pr-2">
                                    {dm.f_name} {dm.l_name}
                                </span>
                                <span className="tabular-nums text-slate-500 shrink-0">{dm.order_count} trips</span>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3 flex items-center gap-1.5">
                        <Star className="h-3.5 w-3.5 text-emerald-600" /> Top Customers
                    </h3>
                    <div className="space-y-2.5">
                        {leaderboards.top_customers.length === 0 ? (
                            <p className="text-xs text-slate-400">No delivered customer orders yet.</p>
                        ) : (
                            leaderboards.top_customers.map((c) => (
                                <div key={c.id} className="flex items-center justify-between text-xs">
                                    <span className="font-medium text-slate-800 truncate pr-2">
                                        {c.f_name} {c.l_name}
                                    </span>
                                    <span className="tabular-nums text-slate-500 shrink-0">{formatCurrency(c.total_spent)}</span>
                                </div>
                            ))
                        )}
                    </div>
                </div>
            </div>
        </AdminShell>
    );
}
