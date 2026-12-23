import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    AlertCircle,
    ArrowRight,
    BarChart2,
    Bike,
    Check,
    CheckCircle2,
    Hourglass,
    PieChart,
    Receipt,
    RotateCcw,
    ShoppingBasket,
    Star,
    Store,
    TrendingUp,
    User,
    XCircle,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { SharedPageProps } from '@/types';

interface SalesPoint {
    label: string;
    total_sell: number;
    commission: number;
    delivery_commission: number;
}

interface DashboardProps {
    orderStats: Record<string, number>;
    kpiSummary?: {
        total_items: number;
        new_items: number;
        total_orders: number;
        new_orders: number;
        total_stores: number;
        new_stores: number;
        total_customers: number;
        new_customers: number;
    };
    commissionChart: SalesPoint[];
    userOverview: { customers: number; stores: number; delivery_men: number };
    leaderboards: {
        top_selling_items: Array<{ id: number; name: string; price: number; order_count: number; avg_rating: number }>;
        top_rated_items?: Array<{ id: number; name: string; price: number; order_count: number; avg_rating: number; rating_count: number }>;
        top_stores: Array<{ id: number; name: string; order_count: number; rating: number }>;
        popular_stores?: Array<{ id: number; name: string; order_count: number; rating: number; reviews_comments_count?: number }>;
        top_delivery_men: Array<{ id: number; f_name: string; l_name: string; phone: string; order_count: number; active: boolean }>;
        top_customers: Array<{ id: number; f_name: string; l_name: string; phone: string; orders_count: number; total_spent: number }>;
    };
    zones: Array<{ id: number; name: string }>;
    filters: {
        period: string;
        sales_period?: string;
        user_period?: string;
        zone_id: number | null;
    };
}

function buildSmoothPath(points: Array<{ x: number; y: number }>): string {
    if (points.length === 0) return '';
    if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
    let d = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;
    for (let i = 0; i < points.length - 1; i++) {
        const p0 = points[i === 0 ? i : i - 1];
        const p1 = points[i];
        const p2 = points[i + 1];
        const p3 = points[i + 2 < points.length ? i + 2 : i + 1];

        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;

        d += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
    }
    return d;
}

function compactAxis(value: number): string {
    const abs = Math.abs(value);
    if (abs >= 1e6) return `${(value / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
    if (abs >= 1e3) return `${(value / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
    return String(Math.round(value));
}

function SalesSplineChart({ data }: { data: SalesPoint[] }) {
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);
    const width = 760;
    const height = 270;
    const pad = { top: 20, right: 20, bottom: 30, left: 48 };
    const plotW = width - pad.left - pad.right;
    const plotH = height - pad.top - pad.bottom;

    const maxVal = useMemo(() => {
        const raw = Math.max(
            10,
            ...data.flatMap((d) => [d.total_sell, d.commission, d.delivery_commission]),
        );
        return Math.ceil(raw / 5) * 5;
    }, [data]);

    const xFor = (i: number) =>
        data.length <= 1 ? pad.left + plotW / 2 : pad.left + (i / (data.length - 1)) * plotW;
    const yFor = (val: number) => pad.top + plotH - (Math.max(0, val) / maxVal) * plotH;

    const sellPts = data.map((d, i) => ({ x: xFor(i), y: yFor(d.total_sell) }));
    const adminPts = data.map((d, i) => ({ x: xFor(i), y: yFor(d.commission) }));
    const dmPts = data.map((d, i) => ({ x: xFor(i), y: yFor(d.delivery_commission) }));

    const sellLine = buildSmoothPath(sellPts);
    const sellArea =
        sellPts.length > 0
            ? `${sellLine} L ${sellPts[sellPts.length - 1].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} L ${sellPts[0].x.toFixed(2)} ${(pad.top + plotH).toFixed(2)} Z`
            : '';
    const adminLine = buildSmoothPath(adminPts);
    const dmLine = buildSmoothPath(dmPts);

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => Math.round(maxVal * ratio));
    const hovered = hoverIdx !== null ? data[hoverIdx] : null;

    return (
        <div className="relative mt-2 w-full">
            <svg viewBox={`0 0 ${width} ${height}`} className="h-[270px] w-full overflow-visible">
                <defs>
                    <linearGradient id="mdbSalesGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#107980" stopOpacity="0.24" />
                        <stop offset="95%" stopColor="#107980" stopOpacity="0.02" />
                    </linearGradient>
                </defs>

                {/* Horizontal Gridlines */}
                {yTicks.map((tick) => {
                    const y = yFor(tick);
                    return (
                        <g key={tick}>
                            <line
                                x1={pad.left}
                                x2={width - pad.right}
                                y1={y}
                                y2={y}
                                stroke="#eef1f5"
                                strokeDasharray="4 4"
                            />
                            <text
                                x={pad.left - 10}
                                y={y + 4}
                                textAnchor="end"
                                className="fill-[#7a879b] text-[11px] tabular-nums"
                            >
                                {compactAxis(tick)}
                            </text>
                        </g>
                    );
                })}

                {/* Area & Splines */}
                {sellArea && <path d={sellArea} fill="url(#mdbSalesGrad)" />}
                {dmLine && <path d={dmLine} fill="none" stroke="#3f8ce8" strokeWidth="2" />}
                {adminLine && <path d={adminLine} fill="none" stroke="#e8a33d" strokeWidth="2" />}
                {sellLine && <path d={sellLine} fill="none" stroke="#107980" strokeWidth="3" />}

                {/* Hover Vertical Line & Dots */}
                {hoverIdx !== null && sellPts[hoverIdx] && (
                    <g>
                        <line
                            x1={sellPts[hoverIdx].x}
                            x2={sellPts[hoverIdx].x}
                            y1={pad.top}
                            y2={pad.top + plotH}
                            stroke="#c9d1dc"
                            strokeDasharray="3 3"
                        />
                        <circle cx={sellPts[hoverIdx].x} cy={sellPts[hoverIdx].y} r="5" fill="#107980" stroke="#fff" strokeWidth="2" />
                        <circle cx={adminPts[hoverIdx].x} cy={adminPts[hoverIdx].y} r="4" fill="#e8a33d" stroke="#fff" strokeWidth="2" />
                        <circle cx={dmPts[hoverIdx].x} cy={dmPts[hoverIdx].y} r="4" fill="#3f8ce8" stroke="#fff" strokeWidth="2" />
                    </g>
                )}

                {/* X-Axis Labels + Invisible Hover Columns */}
                {data.map((d, i) => {
                    const x = xFor(i);
                    const colW = data.length > 1 ? plotW / (data.length - 1) : plotW;
                    return (
                        <g key={d.label}>
                            <text
                                x={x}
                                y={height - 6}
                                textAnchor="middle"
                                className="fill-[#7a879b] text-[11px]"
                            >
                                {d.label}
                            </text>
                            <rect
                                x={x - colW / 2}
                                y={pad.top}
                                width={colW}
                                height={plotH}
                                fill="transparent"
                                className="cursor-crosshair"
                                onMouseEnter={() => setHoverIdx(i)}
                                onMouseLeave={() => setHoverIdx(null)}
                            />
                        </g>
                    );
                })}
            </svg>

            {hovered && hoverIdx !== null && (
                <div
                    className="pointer-events-none absolute top-2 z-10 min-w-[180px] rounded-[10px] border border-[#e9ecf1] bg-white p-2.5 text-xs shadow-[0_14px_28px_-14px_rgba(51,66,87,0.28)]"
                    style={{
                        left: `${Math.min(72, Math.max(8, (hoverIdx / Math.max(1, data.length - 1)) * 80))}%`,
                    }}
                >
                    <div className="mb-1.5 border-b border-[#eef1f5] pb-1 font-semibold text-[#334257]">
                        {hovered.label}
                    </div>
                    <div className="space-y-1 tabular-nums">
                        <div className="flex items-center justify-between gap-4">
                            <span className="text-[#7a879b]">Gross sale</span>
                            <span className="font-semibold text-[#107980]">{formatCurrency(hovered.total_sell)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                            <span className="text-[#7a879b]">Admin comm.</span>
                            <span className="font-semibold text-[#334257]">{formatCurrency(hovered.commission)}</span>
                        </div>
                        <div className="flex items-center justify-between gap-4">
                            <span className="text-[#7a879b]">Delivery comm.</span>
                            <span className="font-semibold text-[#334257]">{formatCurrency(hovered.delivery_commission)}</span>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function UsersDonutChart({ customers, stores, deliveryMen }: { customers: number; stores: number; deliveryMen: number }) {
    const segments = [
        { name: 'Customer', tone: 'teal', color: '#107980', value: customers },
        { name: 'Store', tone: 'amber', color: '#e8a33d', value: stores },
        { name: 'Deliveryman', tone: 'blue', color: '#3f8ce8', value: deliveryMen },
    ];
    const total = customers + stores + deliveryMen;
    const size = 216;
    const strokeW = 24;
    const r = (size - strokeW) / 2;
    const c = 2 * Math.PI * r;

    let offset = 0;
    const arcs =
        total > 0
            ? segments
                  .filter((s) => s.value > 0)
                  .map((s) => {
                      const len = (s.value / total) * c;
                      const currentOffset = offset;
                      offset += len;
                      return { ...s, len, offset: currentOffset };
                  })
            : [];

    return (
        <div>
            <div className="relative flex min-h-[220px] items-center justify-center">
                <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
                    {total === 0 ? (
                        <circle
                            cx={size / 2}
                            cy={size / 2}
                            r={r}
                            fill="none"
                            stroke="#eef1f5"
                            strokeWidth={strokeW}
                        />
                    ) : (
                        arcs.map((arc) => (
                            <circle
                                key={arc.name}
                                cx={size / 2}
                                cy={size / 2}
                                r={r}
                                fill="none"
                                stroke={arc.color}
                                strokeWidth={strokeW}
                                strokeDasharray={`${Math.max(0, arc.len - 2.5)} ${c}`}
                                strokeDashoffset={-arc.offset}
                            />
                        ))
                    )}
                </svg>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[26px] font-bold leading-[1.1] text-[#334257] tabular-nums">
                        {total.toLocaleString()}
                    </span>
                    <span className="mt-1 text-xs text-[#7a879b]">Total users</span>
                </div>
            </div>

            <ul className="mt-4 flex flex-col gap-2">
                {segments.map((seg) => {
                    const share = total > 0 ? Math.round((seg.value / total) * 100) : 0;
                    return (
                        <li
                            key={seg.name}
                            className={`mdb-tone--${seg.tone} flex items-center gap-2.5 rounded-[10px] bg-[#f7f9fb] px-3 py-2 text-[13px]`}
                        >
                            <span className="mdb-dot" />
                            <span className="flex-1 text-[#334257]">{seg.name}</span>
                            <span className="font-bold text-[#334257] tabular-nums">{seg.value.toLocaleString()}</span>
                            <span className="min-w-[40px] text-right text-xs text-[#7a879b] tabular-nums">{share}%</span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

export default function ModuleDashboard({
    orderStats,
    kpiSummary,
    commissionChart,
    userOverview,
    leaderboards,
    zones,
    filters,
}: DashboardProps) {
    const { activeModule } = usePage<SharedPageProps>().props;
    const moduleName = activeModule?.module_name ?? 'Grocery Store';
    const moduleType = activeModule?.module_type ?? 'grocery';
    const isFood = moduleType === 'food';

    const updateFilter = (key: 'period' | 'sales_period' | 'user_period' | 'zone_id', value: string) => {
        router.get(
            '/admin',
            {
                period: key === 'period' ? value : filters.period,
                sales_period: key === 'sales_period' ? value : filters.sales_period,
                user_period: key === 'user_period' ? value : filters.user_period,
                zone_id: key === 'zone_id' ? value || undefined : filters.zone_id ?? undefined,
            },
            { preserveState: true, preserveScroll: true, replace: true },
        );
    };

    const topKpis = [
        {
            label: isFood ? 'Food' : moduleType === 'ecommerce' ? 'Products' : 'Items',
            tone: 'teal',
            total: kpiSummary?.total_items ?? 0,
            newlyAdded: kpiSummary?.new_items ?? 0,
            href: '/admin/item/list',
            icon: ShoppingBasket,
        },
        {
            label: 'Orders',
            tone: 'blue',
            total: kpiSummary?.total_orders ?? orderStats.total_orders ?? 0,
            newlyAdded: kpiSummary?.new_orders ?? orderStats.new_orders ?? 0,
            href: '/admin/order/list/all',
            icon: Receipt,
        },
        {
            label: isFood ? 'Restaurants' : moduleType === 'grocery' ? 'Grocery stores' : 'Stores',
            tone: 'amber',
            total: kpiSummary?.total_stores ?? userOverview.stores,
            newlyAdded: kpiSummary?.new_stores ?? 0,
            href: '/admin/store/list',
            icon: Store,
        },
        {
            label: 'Customers',
            tone: 'violet',
            total: kpiSummary?.total_customers ?? userOverview.customers,
            newlyAdded: kpiSummary?.new_customers ?? 0,
            href: '/admin/users/customer/list',
            icon: User,
        },
    ];

    const activeStatuses = [
        { label: 'Unassigned orders', tone: 'blue', count: orderStats.searching_for_dm ?? 0, href: '/admin/order/list/pending', icon: Hourglass },
        { label: 'Accepted by deliveryman', tone: 'teal', count: orderStats.accepted_by_dm ?? 0, href: '/admin/order/list/accepted', icon: CheckCircle2 },
        { label: isFood ? 'Cooking' : 'Packaging', tone: 'amber', count: orderStats.preparing_in_rs ?? 0, href: '/admin/order/list/processing', icon: ShoppingBasket },
        { label: 'Out for delivery', tone: 'violet', count: orderStats.picked_up ?? 0, href: '/admin/order/list/item_on_the_way', icon: Bike },
    ];

    const closedStatuses = [
        { label: 'Delivered', tone: 'green', count: orderStats.delivered ?? 0, href: '/admin/order/list/delivered', icon: Check },
        { label: 'Canceled', tone: 'red', count: orderStats.canceled ?? 0, href: '/admin/order/list/canceled', icon: XCircle },
        { label: 'Refunded', tone: 'orange', count: orderStats.refunded ?? 0, href: '/admin/order/list/refunded', icon: RotateCcw },
        { label: 'Payment failed', tone: 'slate', count: orderStats.payment_failed ?? orderStats.refund_requested ?? 0, href: '/admin/order/list/failed', icon: AlertCircle },
    ];

    const statusTotal = [...activeStatuses, ...closedStatuses].reduce((acc, s) => acc + s.count, 0);

    const grossTotal = commissionChart.reduce((s, r) => s + r.total_sell, 0);
    const adminCommTotal = commissionChart.reduce((s, r) => s + r.commission, 0);
    const dmCommTotal = commissionChart.reduce((s, r) => s + r.delivery_commission, 0);

    const periodTabs = [
        { value: 'overall', label: 'Overall' },
        { value: 'today', label: 'Today' },
        { value: 'this_year', label: 'This year' },
        { value: 'this_month', label: 'This month' },
        { value: 'this_week', label: 'This week' },
    ];

    return (
        <AdminShell
            title={`${moduleName} · Dashboard`}
            pageIcon={
                moduleType === 'grocery' ? (
                    <img src="/images/module-grocery.png" alt="" className="h-[22px] w-[22px] object-contain" />
                ) : (
                    <Store className="h-5 w-5" />
                )
            }
            actions={
                <select
                    value={filters.zone_id ?? ''}
                    onChange={(e) => updateFilter('zone_id', e.target.value)}
                    aria-label="Zone"
                    className="h-[36px] min-w-[260px] rounded-[8px] border border-[#e9ecf1] bg-white px-3 text-[13px] font-medium text-[#334257] focus:border-[#107980]/50 focus:outline-none focus:ring-2 focus:ring-[#107980]/10"
                >
                    <option value="">All zones</option>
                    {zones.map((z) => (
                        <option key={z.id} value={z.id}>
                            {z.name}
                        </option>
                    ))}
                </select>
            }
        >
            <Head title="Module Dashboard" />

            {/* ================= 1. ORDER STATISTICS CARD ================= */}
            <section className="mdb-card">
                <div className="mdb-card__head">
                    <div className="mdb-card__heading">
                        <span className="mdb-card__heading-icon mdb-tone--blue">
                            <BarChart2 className="h-4 w-4" />
                        </span>
                        <h2 className="mdb-card__title">Order statistics</h2>
                    </div>

                    <div className="mdb-segmented" role="radiogroup" aria-label="Order statistics period">
                        {periodTabs.map((tab) => (
                            <button
                                key={tab.value}
                                type="button"
                                onClick={() => updateFilter('period', tab.value)}
                                className={`mdb-segmented-btn ${filters.period === tab.value ? 'is-active' : ''}`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="mdb-card__body">
                    {/* Top 4 KPI Tiles */}
                    <div className="mdb-kpis">
                        {topKpis.map((kpi) => {
                            const Icon = kpi.icon;
                            return (
                                <Link key={kpi.label} href={kpi.href} className={`mdb-kpi mdb-tone--${kpi.tone}`}>
                                    <div className="mb-2.5 flex items-center justify-between">
                                        <span className="mdb-kpi__icon">
                                            <Icon className="h-5 w-5" />
                                        </span>
                                        <ArrowRight className="mdb-kpi__go h-4 w-4" />
                                    </div>
                                    <span className="text-[13px] font-medium text-[#7a879b]">{kpi.label}</span>
                                    <span className="text-[28px] font-bold leading-[1.15] tracking-tight text-[#334257] tabular-nums">
                                        {kpi.total.toLocaleString()}
                                    </span>
                                    <span className="mt-1.5 flex items-center gap-1.5 text-xs text-[#7a879b]">
                                        <span
                                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold tabular-nums ${
                                                kpi.newlyAdded > 0
                                                    ? 'bg-[#1f9d6b]/10 text-[#1f9d6b]'
                                                    : 'bg-[#f1f4f8] text-[#7a879b]'
                                            }`}
                                        >
                                            {kpi.newlyAdded > 0 && <TrendingUp className="h-3 w-3" />}
                                            {kpi.newlyAdded.toLocaleString()}
                                        </span>
                                        <span>newly added</span>
                                    </span>
                                </Link>
                            );
                        })}
                    </div>

                    {/* Active & Closed Orders Status Groups */}
                    {[
                        { groupLabel: 'Active orders', items: activeStatuses },
                        { groupLabel: 'Closed orders', items: closedStatuses },
                    ].map((group) => (
                        <div key={group.groupLabel} className="mdb-status-group">
                            <div className="mdb-status-group__label">{group.groupLabel}</div>
                            <div className="mdb-statuses">
                                {group.items.map((st) => {
                                    const Icon = st.icon;
                                    const share = statusTotal > 0 ? Math.round((st.count / statusTotal) * 100) : 0;
                                    return (
                                        <Link key={st.label} href={st.href} className={`mdb-status mdb-tone--${st.tone}`}>
                                            <div className="flex items-center gap-3">
                                                <span className="mdb-status__icon">
                                                    <Icon className="h-[17px] w-[17px]" />
                                                </span>
                                                <span className="min-w-0 flex-1 text-[13px] font-medium leading-[1.3] text-[#334257]">
                                                    {st.label}
                                                </span>
                                                <span
                                                    className="flex-none text-[20px] font-bold tabular-nums"
                                                    style={{ color: 'var(--tone)' }}
                                                >
                                                    {st.count.toLocaleString()}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2.5">
                                                <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#eef1f5]">
                                                    <div
                                                        className="h-full rounded-full transition-all"
                                                        style={{ width: `${share}%`, background: 'var(--tone)' }}
                                                    />
                                                </div>
                                                <span className="text-[11px] text-[#7a879b] tabular-nums">{share}%</span>
                                            </div>
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            {/* ================= 2. SALES OVERVIEW + USER STATISTICS ================= */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
                {/* Sales Overview (2/3) */}
                <section className="mdb-card xl:col-span-2">
                    <div className="mdb-card__head">
                        <div className="mdb-card__heading">
                            <span className="mdb-card__heading-icon mdb-tone--teal">
                                <TrendingUp className="h-4 w-4" />
                            </span>
                            <h2 className="mdb-card__title">Sales overview</h2>
                        </div>
                        <select
                            value={filters.sales_period ?? 'this_year'}
                            onChange={(e) => updateFilter('sales_period', e.target.value)}
                            aria-label="Sales overview period"
                            className="h-[34px] min-w-[128px] rounded-[8px] border border-[#e9ecf1] bg-white px-3 text-[13px] font-medium text-[#334257] focus:border-[#107980]/50 focus:outline-none"
                        >
                            <option value="this_year">This year</option>
                            <option value="this_month">This month</option>
                            <option value="this_week">This week</option>
                        </select>
                    </div>

                    <div className="mdb-card__body">
                        <div className="mb-2 grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="mdb-sales-sum__item mdb-tone--teal">
                                <span className="flex items-center gap-1.5 text-xs font-medium text-[#7a879b]">
                                    <span className="mdb-dot" />
                                    Gross sale
                                </span>
                                <span className="text-[18px] font-bold text-[#107980] tabular-nums">
                                    {formatCurrency(grossTotal)}
                                </span>
                            </div>
                            <div className="mdb-sales-sum__item mdb-tone--amber">
                                <span className="flex items-center gap-1.5 text-xs font-medium text-[#7a879b]">
                                    <span className="mdb-dot" />
                                    Admin commission
                                </span>
                                <span className="text-[18px] font-bold text-[#334257] tabular-nums">
                                    {formatCurrency(adminCommTotal)}
                                </span>
                            </div>
                            <div className="mdb-sales-sum__item mdb-tone--blue">
                                <span className="flex items-center gap-1.5 text-xs font-medium text-[#7a879b]">
                                    <span className="mdb-dot" />
                                    Delivery commission
                                </span>
                                <span className="text-[18px] font-bold text-[#334257] tabular-nums">
                                    {formatCurrency(dmCommTotal)}
                                </span>
                            </div>
                        </div>

                        <SalesSplineChart data={commissionChart} />
                    </div>
                </section>

                {/* User Statistics (1/3) */}
                <section className="mdb-card">
                    <div className="mdb-card__head">
                        <div className="mdb-card__heading">
                            <span className="mdb-card__heading-icon mdb-tone--violet">
                                <PieChart className="h-4 w-4" />
                            </span>
                            <h2 className="mdb-card__title">User statistics</h2>
                        </div>
                        <select
                            value={filters.user_period ?? 'overall'}
                            onChange={(e) => updateFilter('user_period', e.target.value)}
                            aria-label="User statistics period"
                            className="h-[34px] min-w-[128px] rounded-[8px] border border-[#e9ecf1] bg-white px-3 text-[13px] font-medium text-[#334257] focus:border-[#107980]/50 focus:outline-none"
                        >
                            <option value="overall">Overall</option>
                            <option value="this_year">This year</option>
                            <option value="this_month">This month</option>
                            <option value="this_week">This week</option>
                        </select>
                    </div>
                    <div className="mdb-card__body">
                        <UsersDonutChart
                            customers={userOverview.customers}
                            stores={userOverview.stores}
                            deliveryMen={userOverview.delivery_men}
                        />
                    </div>
                </section>
            </div>

            {/* ================= 3. LEADERBOARDS GRID (3 COLUMNS) ================= */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                {/* 1. Top selling stores */}
                <LeaderboardCard
                    title="Top selling stores"
                    tone="amber"
                    icon={<Store className="h-4 w-4" />}
                    viewAllHref="/admin/store/list"
                    rows={leaderboards.top_stores.map((s) => ({
                        key: s.id,
                        name: s.name,
                        href: `/admin/store/view/${s.id}`,
                        metricText: `${s.order_count} orders`,
                    }))}
                />

                {/* 2. Most popular stores */}
                <LeaderboardCard
                    title="Most popular stores"
                    tone="violet"
                    icon={<Star className="h-4 w-4" />}
                    viewAllHref="/admin/store/list"
                    rows={(leaderboards.popular_stores ?? leaderboards.top_stores).map((s) => ({
                        key: s.id,
                        name: s.name,
                        href: `/admin/store/view/${s.id}`,
                        metricText: `★ ${Number(s.rating || 0).toFixed(1)}`,
                    }))}
                />

                {/* 3. Top selling items */}
                <LeaderboardCard
                    title={isFood ? 'Top selling foods' : 'Top selling items'}
                    tone="teal"
                    icon={<ShoppingBasket className="h-4 w-4" />}
                    viewAllHref="/admin/item/list"
                    rows={leaderboards.top_selling_items.map((item) => ({
                        key: item.id,
                        name: item.name,
                        sub: formatCurrency(item.price),
                        href: `/admin/item/edit/${item.id}`,
                        metricText: `${item.order_count} sold`,
                    }))}
                />

                {/* 4. Top rated items */}
                <LeaderboardCard
                    title={isFood ? 'Top rated foods' : 'Top rated items'}
                    tone="blue"
                    icon={<Star className="h-4 w-4" />}
                    viewAllHref="/admin/item/reviews"
                    rows={(leaderboards.top_rated_items ?? leaderboards.top_selling_items).map((item) => ({
                        key: item.id,
                        name: item.name,
                        sub: formatCurrency(item.price),
                        href: `/admin/item/edit/${item.id}`,
                        metricText: `★ ${Number(item.avg_rating || 0).toFixed(1)}`,
                    }))}
                />

                {/* 5. Top deliveryman */}
                <LeaderboardCard
                    title="Top deliveryman"
                    tone="green"
                    icon={<Bike className="h-4 w-4" />}
                    viewAllHref="/admin/users/delivery-man/list"
                    rows={leaderboards.top_delivery_men.map((dm) => ({
                        key: dm.id,
                        name: `${dm.f_name} ${dm.l_name}`.trim(),
                        sub: dm.phone,
                        href: `/admin/users/delivery-man/preview/${dm.id}`,
                        metricText: `${dm.order_count} orders`,
                    }))}
                />

                {/* 6. Top customers */}
                <LeaderboardCard
                    title="Top customers"
                    tone="orange"
                    icon={<User className="h-4 w-4" />}
                    viewAllHref="/admin/users/customer/list"
                    emptyText="No delivered customer orders yet."
                    rows={leaderboards.top_customers.map((c) => ({
                        key: c.id,
                        name: `${c.f_name} ${c.l_name}`.trim(),
                        sub: `${c.orders_count} orders`,
                        href: `/admin/users/customer/view/${c.id}`,
                        metricText: formatCurrency(c.total_spent),
                    }))}
                />
            </div>
        </AdminShell>
    );
}

function LeaderboardCard({
    title,
    tone,
    icon,
    viewAllHref,
    rows,
    emptyText = 'No data found',
}: {
    title: string;
    tone: string;
    icon: React.ReactNode;
    viewAllHref: string;
    rows: Array<{ key: number; name: string; sub?: string; href: string; metricText: string }>;
    emptyText?: string;
}) {
    return (
        <section className="mdb-card">
            <div className="mdb-card__head">
                <div className="mdb-card__heading">
                    <span className={`mdb-card__heading-icon mdb-tone--${tone}`}>{icon}</span>
                    <h2 className="mdb-card__title">{title}</h2>
                </div>
                <Link href={viewAllHref} className="inline-flex items-center gap-1 text-[13px] font-medium text-[#107980] hover:underline">
                    View all <ArrowRight className="h-3.5 w-3.5" />
                </Link>
            </div>

            {rows.length > 0 ? (
                <ol className="flex flex-col gap-0.5 px-3 pb-3 pt-2">
                    {rows.map((row, idx) => (
                        <li key={row.key}>
                            <Link
                                href={row.href}
                                className="group flex items-center gap-3 rounded-[10px] px-2 py-2 text-[#334257] transition hover:bg-[#f7f9fb]"
                            >
                                <span className={`mdb-rank ${idx < 3 ? `mdb-rank--${idx + 1}` : ''}`}>{idx + 1}</span>
                                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] border border-[#e9ecf1] bg-[#f7f9fb] text-xs font-bold text-[#7a879b]">
                                    {row.name.slice(0, 2).toUpperCase()}
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[13px] font-semibold text-[#334257] group-hover:text-[#107980]">
                                        {row.name}
                                    </span>
                                    {row.sub && <span className="block truncate text-xs text-[#7a879b]">{row.sub}</span>}
                                </span>
                                <span
                                    className={`mdb-tone--${tone} flex-none rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums`}
                                    style={{
                                        background: 'rgba(var(--tone-rgb), 0.1)',
                                        color: 'var(--tone)',
                                    }}
                                >
                                    {row.metricText}
                                </span>
                            </Link>
                        </li>
                    ))}
                </ol>
            ) : (
                <div className="flex min-h-[200px] flex-col items-center justify-center gap-2 p-6 text-center">
                    <div className="grid h-12 w-12 place-items-center rounded-full bg-[#f1f4f8] text-[#9aa6b8]">{icon}</div>
                    <p className="text-[13px] text-[#7a879b]">{emptyText}</p>
                </div>
            )}
        </section>
    );
}
