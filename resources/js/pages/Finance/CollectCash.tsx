import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    Banknote,
    Download,
    Eye,
    Loader2,
    RefreshCw,
    Store as StoreIcon,
    Truck,
    Wallet,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type CollectorSource = 'store' | 'deliveryman';

interface StoreOption {
    id: number;
    name: string;
    vendor_id?: number | null;
    phone?: string | null;
    vendor?: {
        id: number;
        f_name?: string | null;
        l_name?: string | null;
        phone?: string | null;
    } | null;
}

interface VendorOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
    stores?: Array<{ id: number; name: string }>;
}

interface DeliveryManOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
    zone?: { id: number; name: string } | null;
}

interface AccountBalanceSnapshot {
    cash_in_hand?: number;
    collected_cash?: number;
    earning_balance?: number;
    balance?: number;
    total_earning?: number;
    total_withdrawn?: number;
    pending_withdraw?: number;
    name?: string;
}

interface AccountTransactionRow {
    id: number;
    from_type: string;
    from_id: number;
    current_balance: number;
    amount: number;
    method?: string | null;
    ref?: string | null;
    type?: string | null;
    created_by?: string | null;
    created_at?: string | null;
    payee_name?: string | null;
    store?: { id: number; name: string } | null;
    vendor?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    deliveryman?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    delivery_man?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
}

interface CollectCashProps {
    transactions?: Paginated<AccountTransactionRow> | AccountTransactionRow[];
    account_transactions?: Paginated<AccountTransactionRow> | AccountTransactionRow[];
    account_transaction?: Paginated<AccountTransactionRow> | AccountTransactionRow[];
    stores?: StoreOption[];
    vendors?: VendorOption[];
    deliverymen?: DeliveryManOption[];
    delivery_men?: DeliveryManOption[];
    summary?: {
        total_collected?: number;
        store_collected?: number;
        dm_collected?: number;
        store?: { amount?: number };
        deliveryman?: { amount?: number };
    };
    filters?: {
        search?: string;
        from_type?: string;
    };
}

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> | Array<{ message?: string }> } | undefined;
        if (data?.errors) {
            if (Array.isArray(data.errors) && data.errors[0]?.message) return data.errors[0].message;
            if (!Array.isArray(data.errors)) {
                const first = Object.keys(data.errors)[0];
                if (first && data.errors[first]?.[0]) return data.errors[first][0];
            }
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function getTxPayeeName(tx: AccountTransactionRow): string {
    if (tx.payee_name) return tx.payee_name;
    if (tx.from_type === 'store') {
        const vName = `${tx.vendor?.f_name ?? ''} ${tx.vendor?.l_name ?? ''}`.trim();
        return tx.store?.name ?? (vName || `Vendor #${tx.from_id}`);
    }
    const dm = tx.deliveryman ?? tx.delivery_man;
    const dmName = `${dm?.f_name ?? ''} ${dm?.l_name ?? ''}`.trim();
    return dmName || `Deliveryman #${tx.from_id}`;
}

function CollectCashContent({
    transactions,
    account_transactions,
    account_transaction,
    stores = [],
    vendors = [],
    deliverymen,
    delivery_men,
    summary,
    filters,
}: CollectCashProps) {
    const toast = useToast();
    const source = transactions ?? account_transactions ?? account_transaction;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const dmOptions = deliverymen ?? delivery_men ?? [];
    const storeSelectOptions = useMemo(() => {
        if (stores.length > 0) {
            return stores.map((s) => ({
                id: s.id,
                vendorId: s.vendor_id ?? s.vendor?.id ?? s.id,
                label: `${s.name}${s.phone ? ` (${s.phone})` : ''}`,
            }));
        }
        return vendors.map((v) => ({
            id: v.id,
            vendorId: v.id,
            label: `${v.stores?.[0]?.name ?? `${v.f_name ?? ''} ${v.l_name ?? ''}`.trim()}${v.phone ? ` (${v.phone})` : ''}`,
        }));
    }, [stores, vendors]);

    const [accountType, setAccountType] = useState<CollectorSource>('deliveryman');
    const [selectedId, setSelectedId] = useState<string>(dmOptions[0]?.id ? String(dmOptions[0].id) : '');
    const [method, setMethod] = useState('Cash');
    const [ref, setRef] = useState('');
    const [amount, setAmount] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [balanceLoading, setBalanceLoading] = useState(false);
    const [balanceData, setBalanceData] = useState<AccountBalanceSnapshot | null>(null);
    const [balanceError, setBalanceError] = useState<string | null>(null);

    const [search, setSearch] = useState(filters?.search ?? '');
    const [typeFilter, setTypeFilter] = useState(filters?.from_type ?? 'all');
    const [detailRow, setDetailRow] = useState<AccountTransactionRow | null>(null);

    // Switch default selected entity when toggling store vs deliveryman
    useEffect(() => {
        if (accountType === 'store') {
            setSelectedId(storeSelectOptions[0]?.id ? String(storeSelectOptions[0].id) : '');
        } else {
            setSelectedId(dmOptions[0]?.id ? String(dmOptions[0].id) : '');
        }
    }, [accountType, storeSelectOptions, dmOptions]);

    // Live balance lookup via GET /admin/transactions/account-transaction/account-data/{type}/{id}
    const fetchLiveBalance = async (type: CollectorSource, id: string) => {
        if (!id) {
            setBalanceData(null);
            setBalanceError(null);
            return;
        }
        setBalanceLoading(true);
        setBalanceError(null);
        try {
            const { data } = await axios.get<AccountBalanceSnapshot>(
                `/admin/transactions/account-transaction/account-data/${type}/${id}`,
            );
            setBalanceData(data);
        } catch (err) {
            setBalanceData(null);
            setBalanceError(extractAxiosError(err, 'Unable to load live wallet balance.'));
        } finally {
            setBalanceLoading(false);
        }
    };

    useEffect(() => {
        void fetchLiveBalance(accountType, selectedId);
    }, [accountType, selectedId]);

    const cashInHand = Number(balanceData?.cash_in_hand ?? balanceData?.collected_cash ?? 0);

    const kpi = useMemo(() => {
        const storeSum =
            summary?.store_collected ??
            summary?.store?.amount ??
            rows.filter((r) => r.from_type === 'store').reduce((a, r) => a + Number(r.amount || 0), 0);
        const dmSum =
            summary?.dm_collected ??
            summary?.deliveryman?.amount ??
            rows.filter((r) => r.from_type === 'deliveryman').reduce((a, r) => a + Number(r.amount || 0), 0);
        const total = summary?.total_collected ?? storeSum + dmSum;
        return { total, storeSum, dmSum };
    }, [summary, rows]);

    const applyFilter = (next: { search?: string; from_type?: string; page?: number }) => {
        const nextType = next.from_type ?? typeFilter;
        router.get(
            '/admin/transactions/account-transaction',
            {
                search: (next.search ?? search) || undefined,
                from_type: nextType !== 'all' ? nextType : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const amt = Number(amount || 0);
        if (!selectedId || !Number.isFinite(amt) || amt <= 0) {
            toast.error('Invalid collection', 'Select an account and enter a positive cash amount.');
            return;
        }
        if (balanceData && amt > cashInHand && cashInHand >= 0) {
            toast.error('Exceeds cash in hand', `Collectible cash in hand is ${formatCurrency(cashInHand)}.`);
            return;
        }

        const matchedStore = accountType === 'store' ? storeSelectOptions.find((s) => String(s.id) === selectedId) : null;

        setSubmitting(true);
        try {
            await axios.post('/admin/transactions/account-transaction/store', {
                type: accountType,
                store_id: accountType === 'store' ? Number(selectedId) : undefined,
                vendor_id: accountType === 'store' ? matchedStore?.vendorId : undefined,
                deliveryman_id: accountType === 'deliveryman' ? Number(selectedId) : undefined,
                method: method.trim() || 'Cash',
                ref: ref.trim() || null,
                amount: amt,
            });
            toast.success('Cash collected', `Recorded ${formatCurrency(amt)} cash collection.`);
            setAmount('');
            setRef('');
            await fetchLiveBalance(accountType, selectedId);
            router.reload({ only: ['transactions', 'account_transactions', 'account_transaction', 'summary'] });
        } catch (err) {
            toast.error('Collection failed', extractAxiosError(err, 'Unable to record cash collection.'));
        } finally {
            setSubmitting(false);
        }
    };

    const exportUrl = (type: 'excel' | 'csv') => {
        const params = new URLSearchParams({ type });
        if (search.trim()) params.set('search', search.trim());
        if (typeFilter !== 'all') params.set('from_type', typeFilter);
        return `/admin/transactions/account-transaction/export?${params.toString()}`;
    };

    const columns: ColumnDef<AccountTransactionRow>[] = [
        {
            id: 'id',
            header: 'Tx ID',
            accessor: (tx) => <span className="font-mono text-xs font-semibold text-slate-700">#{tx.id}</span>,
        },
        {
            id: 'from_type',
            header: 'Source',
            accessor: (tx) => (
                <StatusBadge
                    status={tx.from_type === 'store' ? 'confirmed' : 'accepted'}
                    label={tx.from_type === 'store' ? 'Store / Vendor' : 'Deliveryman'}
                />
            ),
        },
        {
            id: 'payee',
            header: 'Collected From',
            accessor: (tx) => <span className="font-semibold text-slate-900">{getTxPayeeName(tx)}</span>,
        },
        {
            id: 'amount',
            header: 'Collected Amount',
            align: 'right',
            accessor: (tx) => (
                <span className="font-semibold tabular-nums text-emerald-700">{formatCurrency(tx.amount)}</span>
            ),
        },
        {
            id: 'current_balance',
            header: 'Balance Snapshot',
            align: 'right',
            accessor: (tx) => (
                <span className="tabular-nums text-xs text-slate-600">{formatCurrency(tx.current_balance)}</span>
            ),
        },
        {
            id: 'method',
            header: 'Method & Ref',
            accessor: (tx) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{tx.method ?? 'Cash'}</p>
                    {tx.ref && <p className="text-slate-500 truncate max-w-[160px]">{tx.ref}</p>}
                </div>
            ),
        },
        {
            id: 'created_at',
            header: 'Recorded At',
            accessor: (tx) => <span className="text-xs text-slate-500">{formatDateTime(tx.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Inspect',
            align: 'right',
            accessor: (tx) => (
                <button
                    type="button"
                    onClick={() => setDetailRow(tx)}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    title="View receipt"
                >
                    <Eye className="h-3.5 w-3.5" />
                </button>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Total Cash Collected</span>
                        <Banknote className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{formatCurrency(kpi.total)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>From Stores / Vendors</span>
                        <StoreIcon className="h-4 w-4 text-sky-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-sky-700">{formatCurrency(kpi.storeSum)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>From Deliverymen</span>
                        <Truck className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-teal-700">{formatCurrency(kpi.dmSum)}</p>
                </div>
            </div>

            {/* Collect Cash Form + Live Balance Card */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form onSubmit={submit} className="lg:col-span-2">
                    <FormSection
                        title="Record Cash Collection"
                        description="Collect COD cash held by a store/vendor or deliveryman. Vendor cash limits are re-evaluated automatically."
                        columns={2}
                    >
                        <FormField name="type" label="Collect From" required>
                            <select
                                id="type"
                                value={accountType}
                                onChange={(e) => setAccountType(e.target.value as CollectorSource)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            >
                                <option value="deliveryman">Deliveryman</option>
                                <option value="store">Store / Vendor</option>
                            </select>
                        </FormField>

                        <FormField name="entity_id" label={accountType === 'store' ? 'Select Store / Vendor' : 'Select Deliveryman'} required>
                            <select
                                id="entity_id"
                                required
                                value={selectedId}
                                onChange={(e) => setSelectedId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            >
                                <option value="">Choose {accountType === 'store' ? 'store / vendor' : 'deliveryman'}...</option>
                                {accountType === 'store'
                                    ? storeSelectOptions.map((s) => (
                                          <option key={s.id} value={s.id}>
                                              {s.label}
                                          </option>
                                      ))
                                    : dmOptions.map((d) => (
                                          <option key={d.id} value={d.id}>
                                              {`${d.f_name ?? ''} ${d.l_name ?? ''}`.trim()}
                                              {d.phone ? ` (${d.phone})` : ''}
                                          </option>
                                      ))}
                            </select>
                        </FormField>

                        <FormField name="amount" label="Amount (S$)" required hint={balanceData ? `Max collectible: ${formatCurrency(cashInHand)}` : undefined}>
                            <input
                                id="amount"
                                type="number"
                                step="0.01"
                                min="0.01"
                                required
                                value={amount}
                                onChange={(e) => setAmount(e.target.value)}
                                placeholder="0.00"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <FormField name="method" label="Payment Method" required>
                            <input
                                id="method"
                                type="text"
                                required
                                maxLength={191}
                                value={method}
                                onChange={(e) => setMethod(e.target.value)}
                                placeholder="e.g. Cash, PayNow, Bank Deposit"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <FormField name="ref" label="Reference / Receipt No. (Optional)" className="md:col-span-2">
                            <input
                                id="ref"
                                type="text"
                                maxLength={191}
                                value={ref}
                                onChange={(e) => setRef(e.target.value)}
                                placeholder="e.g. Cash handover receipt #SG-2026-104"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <div className="md:col-span-2 flex items-center justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setAmount('');
                                    setRef('');
                                }}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Reset
                            </button>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                                Collect Cash
                            </button>
                        </div>
                    </FormSection>
                </form>

                {/* Live Balance Lookup Panel */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2">
                                <Wallet className="h-4 w-4 text-teal-700" />
                                <h3 className="text-sm font-semibold text-slate-900">Live Account Balance</h3>
                            </div>
                            <button
                                type="button"
                                disabled={!selectedId || balanceLoading}
                                onClick={() => void fetchLiveBalance(accountType, selectedId)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                                title="Refresh live balance"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${balanceLoading ? 'animate-spin text-teal-700' : ''}`} />
                            </button>
                        </div>

                        {!selectedId ? (
                            <p className="mt-4 text-xs text-slate-500">
                                Select a {accountType === 'store' ? 'store / vendor' : 'deliveryman'} to fetch their live cash-in-hand balance.
                            </p>
                        ) : balanceLoading ? (
                            <div className="mt-6 flex items-center gap-2 text-xs text-slate-500">
                                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                                Querying live wallet balance...
                            </div>
                        ) : balanceError ? (
                            <p className="mt-4 rounded-lg bg-rose-50 p-3 text-xs text-rose-700">{balanceError}</p>
                        ) : balanceData ? (
                            <div className="mt-4 space-y-3">
                                <div className="rounded-lg bg-teal-50/70 border border-teal-200 p-3">
                                    <p className="text-xs text-teal-800">Cash in Hand (Collectible)</p>
                                    <p className="mt-1 text-2xl font-bold tabular-nums text-teal-900">
                                        {formatCurrency(cashInHand)}
                                    </p>
                                </div>
                                <dl className="space-y-2 text-xs">
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Earning Balance</dt>
                                        <dd className="font-semibold tabular-nums text-slate-900">
                                            {formatCurrency(balanceData.earning_balance ?? balanceData.balance ?? 0)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Total Earning</dt>
                                        <dd className="tabular-nums text-slate-700">{formatCurrency(balanceData.total_earning)}</dd>
                                    </div>
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Total Withdrawn</dt>
                                        <dd className="tabular-nums text-slate-700">{formatCurrency(balanceData.total_withdrawn)}</dd>
                                    </div>
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Pending Withdraw</dt>
                                        <dd className="tabular-nums text-slate-700">{formatCurrency(balanceData.pending_withdraw)}</dd>
                                    </div>
                                </dl>
                            </div>
                        ) : null}
                    </div>

                    {balanceData && cashInHand > 0 && (
                        <button
                            type="button"
                            onClick={() => setAmount(cashInHand.toFixed(2))}
                            className="mt-4 w-full rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                            Fill Full Cash in Hand ({formatCurrency(cashInHand)})
                        </button>
                    )}
                </div>
            </div>

            {/* Transaction Ledger */}
            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        {(['all', 'deliveryman', 'store'] as const).map((ft) => (
                            <button
                                key={ft}
                                type="button"
                                onClick={() => {
                                    setTypeFilter(ft);
                                    applyFilter({ from_type: ft, page: 1 });
                                }}
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                    typeFilter === ft
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                {ft === 'all' ? 'All Sources' : ft === 'store' ? 'Stores / Vendors' : 'Deliverymen'}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-2">
                        <a
                            href={exportUrl('excel')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                        <a
                            href={exportUrl('csv')}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            CSV
                        </a>
                    </div>
                </div>

                <DataTable
                    columns={columns}
                    data={rows}
                    search={{
                        value: search,
                        placeholder: 'Search by payee, method, or reference...',
                        onChange: (val) => {
                            setSearch(val);
                            applyFilter({ search: val, page: 1 });
                        },
                    }}
                    pagination={
                        pagination
                            ? {
                                  currentPage: pagination.current_page,
                                  lastPage: pagination.last_page,
                                  perPage: pagination.per_page,
                                  total: pagination.total,
                                  onPageChange: (p) => applyFilter({ page: p }),
                              }
                            : undefined
                    }
                    emptyState={{
                        icon: <Banknote className="h-8 w-8" />,
                        title: 'No cash collection transactions',
                        description: 'Recorded cash collections from stores and deliverymen appear here.',
                    }}
                />
            </div>

            {/* Transaction Receipt Modal */}
            {detailRow && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-base font-semibold text-slate-900">Cash Receipt #{detailRow.id}</h3>
                            <button
                                type="button"
                                onClick={() => setDetailRow(null)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <dl className="mt-4 space-y-2.5 text-sm">
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Collected From</dt>
                                <dd className="font-semibold text-slate-900">{getTxPayeeName(detailRow)}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Source Type</dt>
                                <dd className="capitalize text-slate-700">{detailRow.from_type}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Amount Collected</dt>
                                <dd className="font-bold tabular-nums text-emerald-700">{formatCurrency(detailRow.amount)}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Balance Snapshot</dt>
                                <dd className="tabular-nums text-slate-700">{formatCurrency(detailRow.current_balance)}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Method</dt>
                                <dd className="text-slate-700">{detailRow.method ?? 'Cash'}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Reference</dt>
                                <dd className="text-slate-700">{detailRow.ref ?? '—'}</dd>
                            </div>
                            <div className="flex justify-between">
                                <dt className="text-slate-500">Recorded At</dt>
                                <dd className="text-slate-700">{formatDateTime(detailRow.created_at)}</dd>
                            </div>
                        </dl>
                        <div className="mt-5 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setDetailRow(null)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function CollectCash(props: CollectCashProps) {
    return (
        <AdminShell
            title="Collect Cash"
            subtitle="Record cash-on-delivery collections from stores and deliverymen with live wallet balance lookup."
        >
            <Head title="Collect Cash" />
            <CollectCashContent {...props} />
        </AdminShell>
    );
}
