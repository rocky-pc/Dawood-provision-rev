import { Head, router, usePage } from '@inertiajs/react';
import {
    BarChart3,
    Calendar,
    Download,
    FileSpreadsheet,
    FileText,
    Filter,
    Package,
    Receipt,
    RefreshCw,
    Store,
    TrendingUp,
    Truck,
    Wallet,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated, SharedPageProps } from '@/types';

export type ReportKey =
    | 'day-wise-report'
    | 'parcel-transaction-report'
    | 'admin-earning-report'
    | 'store-earning-report'
    | 'deliveryman-earning-report'
    | 'order-report'
    | 'parcel-report'
    | 'store-summary-report'
    | 'store-wise-report'
    | 'item-wise-report'
    | 'stock-report'
    | 'low-stock-report'
    | 'expense-report'
    | 'disbursement-report'
    | 'get-tax-report'
    | 'vendor-wise-taxes';

interface ReportDefinition {
    key: ReportKey;
    label: string;
    category: 'Financial' | 'Sales & Orders' | 'Inventory' | 'Tax & Payouts';
    href: string;
    exportHref: string;
    description: string;
    supportsStoreFilter?: boolean;
    supportsZoneFilter?: boolean;
    supportsModuleFilter?: boolean;
}

const REPORT_DEFINITIONS: ReportDefinition[] = [
    {
        key: 'day-wise-report',
        label: 'Day-Wise Transactions',
        category: 'Financial',
        href: '/admin/transactions/report/day-wise-report',
        exportHref: '/admin/transactions/report/day-wise-report-export',
        description: 'Daily order ledger, admin commission, store payouts, and delivery fees.',
        supportsZoneFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'parcel-transaction-report',
        label: 'Parcel Transactions',
        category: 'Financial',
        href: '/admin/transactions/report/parcel-transaction-report',
        exportHref: '/admin/transactions/report/parcel-transaction-report-export',
        description: 'Parcel delivery transactions, distance charges, and rider commission.',
        supportsZoneFilter: true,
    },
    {
        key: 'admin-earning-report',
        label: 'Admin Earnings',
        category: 'Financial',
        href: '/admin/transactions/report/admin-earning-report',
        exportHref: '/admin/transactions/report/admin-earning-export',
        description: 'Platform net revenue, commissions, subscription fees, and admin expenses.',
        supportsZoneFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'store-earning-report',
        label: 'Store Earnings',
        category: 'Financial',
        href: '/admin/transactions/report/store-earning-report',
        exportHref: '/admin/transactions/report/store-earning-export',
        description: 'Vendor gross sales, platform deductions, discounts, and net settlement.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
    },
    {
        key: 'deliveryman-earning-report',
        label: 'DM Earnings',
        category: 'Financial',
        href: '/admin/transactions/report/deliveryman-earning-report',
        exportHref: '/admin/transactions/report/admin-deliveryman-earning-export',
        description: 'Delivery fleet fees, tips, surge incentives, and cash-in-hand summaries.',
        supportsZoneFilter: true,
    },
    {
        key: 'order-report',
        label: 'Order Report',
        category: 'Sales & Orders',
        href: '/admin/transactions/report/order-report',
        exportHref: '/admin/transactions/report/order-report-export',
        description: 'Order volume breakdown by status, payment method, and fulfillment channel.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'parcel-report',
        label: 'Parcel Report',
        category: 'Sales & Orders',
        href: '/admin/transactions/report/parcel-report',
        exportHref: '/admin/transactions/report/parcel-report-export',
        description: 'Parcel order metrics across Singapore zones and weight/vehicle tiers.',
        supportsZoneFilter: true,
    },
    {
        key: 'store-summary-report',
        label: 'Store Summary',
        category: 'Sales & Orders',
        href: '/admin/transactions/report/store-summary-report',
        exportHref: '/admin/transactions/report/store-summary-report-export',
        description: 'Store-level order totals, refund rates, completion ratios, and ratings.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
    },
    {
        key: 'store-wise-report',
        label: 'Store-Wise Sales',
        category: 'Sales & Orders',
        href: '/admin/transactions/report/store-wise-report',
        exportHref: '/admin/transactions/report/store-wise-sales-report-export',
        description: 'Detailed per-store sales performance, tax collected, and order trends.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
    },
    {
        key: 'item-wise-report',
        label: 'Item-Wise Sales',
        category: 'Inventory',
        href: '/admin/transactions/report/item-wise-report',
        exportHref: '/admin/transactions/report/item-wise-export',
        description: 'Product SKU velocity, unit quantities sold, discounts, and gross revenue.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'stock-report',
        label: 'Stock Report',
        category: 'Inventory',
        href: '/admin/transactions/report/stock-report',
        exportHref: '/admin/transactions/report/stock-wise-report-search',
        description: 'Current warehouse and store SKU stock levels across active catalogs.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'low-stock-report',
        label: 'Low Stock Report',
        category: 'Inventory',
        href: '/admin/transactions/report/low-stock-report',
        exportHref: '/admin/transactions/report/low-stock-wise-report-search',
        description: 'Items approaching or below reorder thresholds requiring restock.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'expense-report',
        label: 'Expense Report',
        category: 'Tax & Payouts',
        href: '/admin/transactions/report/expense-report',
        exportHref: '/admin/transactions/report/expense-export',
        description: 'Admin-borne coupon discounts, free delivery subsidies, and flash promos.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
    },
    {
        key: 'disbursement-report',
        label: 'Disbursement Report',
        category: 'Tax & Payouts',
        href: '/admin/transactions/report/disbursement-report',
        exportHref: '/admin/transactions/report/disbursement-report-export/excel',
        description: 'Completed and pending store & deliveryman disbursement batch statements.',
        supportsStoreFilter: true,
    },
    {
        key: 'get-tax-report',
        label: 'Admin Tax Report',
        category: 'Tax & Payouts',
        href: '/admin/transactions/report/get-tax-report',
        exportHref: '/admin/transactions/report/admin-tax-report-export',
        description: 'Platform GST/VAT summary collected on commissions and delivery fees.',
        supportsZoneFilter: true,
        supportsModuleFilter: true,
    },
    {
        key: 'vendor-wise-taxes',
        label: 'Vendor VAT Report',
        category: 'Tax & Payouts',
        href: '/admin/transactions/report/vendor-wise-taxes',
        exportHref: '/admin/transactions/report/vendor-wise-taxes-export',
        description: 'Store-by-store GST/VAT tax collected and taxable order totals.',
        supportsZoneFilter: true,
        supportsStoreFilter: true,
    },
];

interface ReportKpi {
    key?: string;
    label: string;
    value: number | string;
    format?: 'currency' | 'number' | 'percent' | 'text';
    tone?: 'default' | 'teal' | 'emerald' | 'amber' | 'rose' | 'sky';
    hint?: string;
}

interface ReportColumnMeta {
    id?: string;
    key?: string;
    header?: string;
    label?: string;
    format?: 'currency' | 'date' | 'status' | 'number' | 'text';
    type?: 'currency' | 'date' | 'status' | 'number' | 'text';
    align?: 'left' | 'center' | 'right';
}

interface FilterOption {
    id: number | string;
    name: string;
}

export type GenericReportRow = Record<string, unknown> & { id: string | number };

interface ReportViewerProps {
    reportKey?: string;
    report_key?: string;
    reportType?: string;
    title?: string;
    subtitle?: string;
    rows?: Paginated<Record<string, unknown>> | Array<Record<string, unknown>>;
    data?: Paginated<Record<string, unknown>> | Array<Record<string, unknown>>;
    records?: Paginated<Record<string, unknown>> | Array<Record<string, unknown>>;
    summary?: Record<string, number | string> | ReportKpi[];
    kpis?: ReportKpi[];
    columns?: ReportColumnMeta[];
    zones?: FilterOption[];
    stores?: FilterOption[];
    filters?: {
        from?: string;
        to?: string;
        filter?: string;
        zone_id?: string | number;
        store_id?: string | number;
        module_id?: string | number;
        search?: string;
        tab?: string;
    };
    exportBaseUrl?: string;
    exportUrls?: {
        xlsx?: string;
        csv?: string;
        pdf?: string;
    };
}

function inferReportKey(url: string, explicitKey?: string): ReportKey {
    if (explicitKey) {
        const match = REPORT_DEFINITIONS.find((d) => d.key === explicitKey);
        if (match) return match.key;
        if (explicitKey === 'get-tax-export') return 'get-tax-report';
    }
    const cleanUrl = url.split('?')[0];
    const found = REPORT_DEFINITIONS.find((d) => cleanUrl.includes(d.key));
    if (found) return found.key;
    if (cleanUrl.includes('get-tax-export')) return 'get-tax-report';
    return 'day-wise-report';
}

function normalizeRows(
    source?: Paginated<Record<string, unknown>> | Array<Record<string, unknown>>,
): {
    items: GenericReportRow[];
    pagination?: { currentPage: number; perPage: number; total: number; lastPage: number };
} {
    if (!source) return { items: [] };
    if (Array.isArray(source)) {
        return {
            items: source.map((row, idx) => ({
                ...row,
                id: (row.id as string | number | undefined) ?? (row.order_id as string | number | undefined) ?? idx + 1,
            })),
        };
    }
    return {
        items: (source.data ?? []).map((row, idx) => ({
            ...row,
            id: (row.id as string | number | undefined) ?? (row.order_id as string | number | undefined) ?? idx + 1,
        })),
        pagination: {
            currentPage: source.current_page ?? 1,
            perPage: source.per_page ?? 25,
            total: source.total ?? 0,
            lastPage: source.last_page ?? 1,
        },
    };
}

function humanizeKey(key: string): string {
    return key.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function isCurrencyField(key: string): boolean {
    return /amount|earning|commission|charge|tax|vat|fee|discount|expense|total|price|payout|revenue|balance|net|gross|subtotal/i.test(
        key,
    ) && !/count|qty|quantity|orders|items|total_orders|total_items/i.test(key);
}

function formatCellValue(val: unknown, key: string, formatHint?: string): string {
    if (val === null || val === undefined || val === '') return '—';
    if (formatHint === 'currency' || (!formatHint && isCurrencyField(key) && !Number.isNaN(Number(val)))) {
        return formatCurrency(val as number | string);
    }
    if (formatHint === 'date' || /created_at|updated_at|_date$|date$/i.test(key)) {
        if (typeof val === 'string' && val.length >= 10) return formatDateTime(val);
    }
    if (typeof val === 'object') {
        const obj = val as Record<string, unknown>;
        return String(obj.name ?? obj.title ?? obj.label ?? obj.id ?? JSON.stringify(val));
    }
    return String(val);
}

export default function ReportViewer({
    reportKey,
    report_key,
    reportType,
    title,
    subtitle,
    rows,
    data,
    records,
    summary,
    kpis,
    columns: backendColumns,
    zones = [],
    stores = [],
    filters = {},
    exportBaseUrl,
    exportUrls,
}: ReportViewerProps) {
    const page = usePage<SharedPageProps>();
    const { modules } = page.props;

    const activeKey = inferReportKey(page.url, reportKey ?? report_key ?? reportType);
    const activeDef = useMemo(
        () => REPORT_DEFINITIONS.find((r) => r.key === activeKey) ?? REPORT_DEFINITIONS[0],
        [activeKey],
    );

    const [filterPreset, setFilterPreset] = useState(filters.filter ?? 'all_time');
    const [fromDate, setFromDate] = useState(filters.from ?? '');
    const [toDate, setToDate] = useState(filters.to ?? '');
    const [zoneId, setZoneId] = useState(String(filters.zone_id ?? ''));
    const [storeId, setStoreId] = useState(String(filters.store_id ?? ''));
    const [moduleId, setModuleId] = useState(String(filters.module_id ?? ''));
    const [searchQuery, setSearchQuery] = useState(filters.search ?? '');
    const [categoryFilter, setCategoryFilter] = useState<string>('All');
    const [busySwitch, setBusySwitch] = useState(false);

    const normalized = useMemo(
        () => normalizeRows(rows ?? data ?? records),
        [rows, data, records],
    );

    const kpiCards: ReportKpi[] = useMemo(() => {
        if (kpis && kpis.length > 0) return kpis;
        if (Array.isArray(summary) && summary.length > 0) return summary;
        if (summary && !Array.isArray(summary)) {
            return Object.entries(summary)
                .slice(0, 6)
                .map(([key, value]) => ({
                    key,
                    label: humanizeKey(key),
                    value,
                    format: isCurrencyField(key) ? 'currency' : typeof value === 'number' ? 'number' : 'text',
                    tone: /admin|commission|earning|profit/i.test(key)
                        ? 'teal'
                        : /expense|refund|cancel|low/i.test(key)
                          ? 'rose'
                          : /tax|vat/i.test(key)
                            ? 'amber'
                            : 'default',
                }));
        }
        return [
            { label: 'Total Records', value: normalized.pagination?.total ?? normalized.items.length, format: 'number', tone: 'teal' },
            { label: 'Filter Range', value: filterPreset === 'custom' && fromDate && toDate ? `${fromDate} → ${toDate}` : humanizeKey(filterPreset), format: 'text', tone: 'sky' },
        ];
    }, [kpis, summary, normalized, filterPreset, fromDate, toDate]);

    const tableColumns: ColumnDef<GenericReportRow>[] = useMemo(() => {
        if (backendColumns && backendColumns.length > 0) {
            return backendColumns.map((col, idx) => {
                const colId = col.id ?? col.key ?? `col_${idx}`;
                const colHeader = col.header ?? col.label ?? humanizeKey(colId);
                const colFmt = col.format ?? col.type;
                return {
                    id: colId,
                    header: colHeader,
                    align: col.align ?? (colFmt === 'currency' || colFmt === 'number' ? 'right' : 'left'),
                    accessor: (row) => {
                        const raw = row[colId];
                        if (colFmt === 'status' && raw !== undefined && raw !== null) {
                            return <StatusBadge status={String(raw)} />;
                        }
                        if (colId === 'id' && row.statement_url && activeDef.key === 'day-wise-report') {
                            return (
                                <div className="flex items-center gap-2">
                                    <span>#{String(raw)}</span>
                                    <a
                                        href={String(row.statement_url)}
                                        className="text-xs font-medium text-teal-700 hover:underline"
                                        title="Download statement PDF"
                                    >
                                        PDF
                                    </a>
                                </div>
                            );
                        }
                        return (
                            <span className={colFmt === 'currency' || colFmt === 'number' ? 'tabular-nums font-medium' : ''}>
                                {formatCellValue(raw, colId, colFmt)}
                            </span>
                        );
                    },
                };
            });
        }

        const first = normalized.items[0];
        if (!first) {
            return [
                { id: 'id', header: 'ID', accessor: 'id' },
                { id: 'summary', header: 'Record', accessor: () => '—' },
            ];
        }

        const keys = Object.keys(first).filter((k) => !['translations', 'pivot', 'deleted_at'].includes(k)).slice(0, 9);
        return keys.map((key) => {
            const isStatus = /status$/i.test(key);
            const isCurr = isCurrencyField(key);
            return {
                id: key,
                header: humanizeKey(key),
                align: isCurr ? 'right' : 'left',
                accessor: (row) => {
                    const val = row[key];
                    if (isStatus && val !== null && val !== undefined) {
                        return <StatusBadge status={String(val)} />;
                    }
                    return (
                        <span className={isCurr ? 'tabular-nums font-medium text-slate-900' : ''}>
                            {formatCellValue(val, key)}
                        </span>
                    );
                },
            };
        });
    }, [backendColumns, normalized.items, activeDef.key]);

    const buildQueryParams = (extra?: Record<string, string | number>) => {
        const params: Record<string, string | number> = {};
        if (filterPreset) params.filter = filterPreset;
        if (fromDate) params.from = fromDate;
        if (toDate) params.to = toDate;
        if (zoneId) params.zone_id = zoneId;
        if (storeId) params.store_id = storeId;
        if (moduleId) params.module_id = moduleId;
        if (searchQuery.trim()) params.search = searchQuery.trim();
        if (extra) {
            Object.entries(extra).forEach(([k, v]) => {
                if (v !== '' && v !== undefined) params[k] = v;
            });
        }
        return params;
    };

    const visitReport = (href: string, extra?: Record<string, string | number>) => {
        setBusySwitch(true);
        router.get(href, buildQueryParams(extra), {
            preserveState: false,
            onFinish: () => setBusySwitch(false),
        });
    };

    const applyFilters = (e: FormEvent) => {
        e.preventDefault();
        visitReport(activeDef.href, { page: 1 });
    };

    const resetFilters = () => {
        setFilterPreset('all_time');
        setFromDate('');
        setToDate('');
        setZoneId('');
        setStoreId('');
        setModuleId('');
        setSearchQuery('');
        setBusySwitch(true);
        router.get(activeDef.href, {}, { preserveState: false, onFinish: () => setBusySwitch(false) });
    };

    const buildExportHref = (format: 'xlsx' | 'csv' | 'pdf') => {
        const overrideUrl =
            format === 'xlsx'
                ? exportUrls?.xlsx
                : format === 'csv'
                  ? exportUrls?.csv
                  : exportUrls?.pdf;
        const base = overrideUrl ?? `${exportBaseUrl ?? `${activeDef.href}/export`}/${format}`;
        const qs = new URLSearchParams(
            Object.entries(buildQueryParams()).map(([k, v]) => [k, String(v)]),
        ).toString();
        return qs ? `${base}${base.includes('?') ? '&' : '?'}${qs}` : base;
    };

    const categories = ['All', 'Financial', 'Sales & Orders', 'Inventory', 'Tax & Payouts'] as const;
    const visibleReports = useMemo(
        () =>
            categoryFilter === 'All'
                ? REPORT_DEFINITIONS
                : REPORT_DEFINITIONS.filter((r) => r.category === categoryFilter),
        [categoryFilter],
    );

    const kpiToneClass = (tone?: ReportKpi['tone']) => {
        switch (tone) {
            case 'teal':
                return 'text-teal-700';
            case 'emerald':
                return 'text-emerald-700';
            case 'amber':
                return 'text-amber-600';
            case 'rose':
                return 'text-rose-600';
            case 'sky':
                return 'text-sky-700';
            default:
                return 'text-slate-900';
        }
    };

    const categoryIcon = (cat: ReportDefinition['category']) => {
        switch (cat) {
            case 'Financial':
                return <Wallet className="h-3.5 w-3.5" />;
            case 'Sales & Orders':
                return <TrendingUp className="h-3.5 w-3.5" />;
            case 'Inventory':
                return <Package className="h-3.5 w-3.5" />;
            case 'Tax & Payouts':
                return <Receipt className="h-3.5 w-3.5" />;
        }
    };

    return (
        <AdminShell
            title={title ?? activeDef.label}
            subtitle={subtitle ?? activeDef.description}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href={buildExportHref('xlsx')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
                        XLSX
                    </a>
                    <a
                        href={buildExportHref('csv')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-4 w-4 text-sky-700" />
                        CSV
                    </a>
                    <a
                        href={buildExportHref('pdf')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <FileText className="h-4 w-4" />
                        PDF Statement
                    </a>
                </div>
            }
        >
            <Head title={`${title ?? activeDef.label} - Reports`} />

            <div className="space-y-5">
                {/* Report Switcher Matrix */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <BarChart3 className="h-4 w-4 text-teal-700" />
                            <span>Report Suite ({REPORT_DEFINITIONS.length} Active Reports)</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                            {categories.map((cat) => (
                                <button
                                    key={cat}
                                    type="button"
                                    onClick={() => setCategoryFilter(cat)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                                        categoryFilter === cat
                                            ? 'bg-slate-900 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                        {visibleReports.map((rep) => {
                            const isActive = rep.key === activeDef.key;
                            return (
                                <button
                                    key={rep.key}
                                    type="button"
                                    disabled={busySwitch}
                                    onClick={() => visitReport(rep.href)}
                                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                                        isActive
                                            ? 'border-teal-700 bg-teal-50 text-teal-800 font-semibold shadow-2xs'
                                            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                    }`}
                                >
                                    {categoryIcon(rep.category)}
                                    {rep.label}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Filter Bar */}
                <form
                    onSubmit={applyFilters}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
                        <div>
                            <label htmlFor="report-filter-preset" className="block text-xs font-medium text-slate-700 mb-1">
                                <Calendar className="inline h-3.5 w-3.5 mr-1 text-slate-400" />
                                Date Range
                            </label>
                            <select
                                id="report-filter-preset"
                                value={filterPreset}
                                onChange={(e) => setFilterPreset(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            >
                                <option value="all_time">All Time</option>
                                <option value="this_year">This Year</option>
                                <option value="previous_year">Previous Year</option>
                                <option value="this_month">This Month</option>
                                <option value="this_week">This Week</option>
                                <option value="custom">Custom Dates</option>
                            </select>
                        </div>

                        <div>
                            <label htmlFor="report-from" className="block text-xs font-medium text-slate-700 mb-1">
                                From Date
                            </label>
                            <input
                                id="report-from"
                                type="date"
                                value={fromDate}
                                onChange={(e) => {
                                    setFromDate(e.target.value);
                                    setFilterPreset('custom');
                                }}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </div>

                        <div>
                            <label htmlFor="report-to" className="block text-xs font-medium text-slate-700 mb-1">
                                To Date
                            </label>
                            <input
                                id="report-to"
                                type="date"
                                value={toDate}
                                onChange={(e) => {
                                    setToDate(e.target.value);
                                    setFilterPreset('custom');
                                }}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </div>

                        {activeDef.supportsZoneFilter && (
                            <div>
                                <label htmlFor="report-zone" className="block text-xs font-medium text-slate-700 mb-1">
                                    <Truck className="inline h-3.5 w-3.5 mr-1 text-slate-400" />
                                    Zone
                                </label>
                                <select
                                    id="report-zone"
                                    value={zoneId}
                                    onChange={(e) => setZoneId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                >
                                    <option value="">All Zones</option>
                                    {zones.map((z) => (
                                        <option key={z.id} value={String(z.id)}>
                                            {z.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {activeDef.supportsStoreFilter && (
                            <div>
                                <label htmlFor="report-store" className="block text-xs font-medium text-slate-700 mb-1">
                                    <Store className="inline h-3.5 w-3.5 mr-1 text-slate-400" />
                                    Store / Vendor
                                </label>
                                <select
                                    id="report-store"
                                    value={storeId}
                                    onChange={(e) => setStoreId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                >
                                    <option value="">All Stores</option>
                                    {stores.map((s) => (
                                        <option key={s.id} value={String(s.id)}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        {activeDef.supportsModuleFilter && (
                            <div>
                                <label htmlFor="report-module" className="block text-xs font-medium text-slate-700 mb-1">
                                    Module
                                </label>
                                <select
                                    id="report-module"
                                    value={moduleId}
                                    onChange={(e) => setModuleId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                >
                                    <option value="">All Modules</option>
                                    {modules.map((m) => (
                                        <option key={m.id} value={String(m.id)}>
                                            {m.module_name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}

                        <div className="flex items-center gap-2">
                            <button
                                type="submit"
                                disabled={busySwitch}
                                className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-700 px-3 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Filter className="h-4 w-4" />
                                Apply
                            </button>
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50"
                                title="Reset filters"
                            >
                                <RefreshCw className="h-4 w-4" />
                            </button>
                        </div>
                    </div>
                </form>

                {/* Summary KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {kpiCards.map((kpi, idx) => (
                        <div key={kpi.key ?? idx} className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <p className="text-xs font-medium text-slate-500">{kpi.label}</p>
                            <p className={`mt-1.5 text-2xl font-bold tabular-nums ${kpiToneClass(kpi.tone)}`}>
                                {kpi.format === 'currency'
                                    ? formatCurrency(kpi.value)
                                    : kpi.format === 'percent'
                                      ? `${Number(kpi.value ?? 0).toFixed(2)}%`
                                      : kpi.format === 'number'
                                        ? Number(kpi.value ?? 0).toLocaleString('en-SG')
                                        : String(kpi.value ?? '—')}
                            </p>
                            {kpi.hint && <p className="mt-1 text-xs text-slate-400">{kpi.hint}</p>}
                        </div>
                    ))}
                </div>

                {/* Report DataTable */}
                <DataTable
                    columns={tableColumns}
                    data={normalized.items}
                    loading={busySwitch}
                    search={{
                        value: searchQuery,
                        placeholder: `Search ${activeDef.label.toLowerCase()}...`,
                        onChange: (val) => {
                            setSearchQuery(val);
                            if (val === '') {
                                visitReport(activeDef.href, { search: '', page: 1 });
                            }
                        },
                    }}
                    toolbarSlot={
                        <button
                            type="button"
                            onClick={() => visitReport(activeDef.href, { page: 1 })}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                            <Filter className="h-3.5 w-3.5" />
                            Search
                        </button>
                    }
                    pagination={
                        normalized.pagination
                            ? {
                                  currentPage: normalized.pagination.currentPage,
                                  perPage: normalized.pagination.perPage,
                                  total: normalized.pagination.total,
                                  lastPage: normalized.pagination.lastPage,
                                  onPageChange: (nextPage) => visitReport(activeDef.href, { page: nextPage }),
                              }
                            : undefined
                    }
                    emptyState={{
                        icon: <BarChart3 className="h-8 w-8" />,
                        title: `No ${activeDef.label.toLowerCase()} data`,
                        description: 'Try expanding the date range or clearing zone/store filters.',
                    }}
                />
            </div>
        </AdminShell>
    );
}
