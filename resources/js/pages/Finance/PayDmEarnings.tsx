import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    Calendar,
    Download,
    Loader2,
    Receipt,
    RefreshCw,
    Trash2,
    Truck,
    Users,
    Wallet,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface DmOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    phone?: string | null;
    zone?: { id: number; name: string } | null;
    wallet?: {
        total_earning?: number;
        total_withdrawn?: number;
        pending_withdraw?: number;
        collected_cash?: number;
    } | null;
}

interface DmBalanceSnapshot {
    earning_balance?: number;
    balance?: number;
    cash_in_hand?: number;
    collected_cash?: number;
    total_earning?: number;
    total_withdrawn?: number;
    pending_withdraw?: number;
}

interface ProvideEarningRow {
    id: number;
    delivery_man_id: number;
    amount: number;
    method?: string | null;
    ref?: string | null;
    created_at?: string | null;
    deliveryman?: DmOption | null;
    delivery_man?: DmOption | null;
}

interface PayDmEarningsProps {
    earnings?: Paginated<ProvideEarningRow> | ProvideEarningRow[];
    provide_dm_earning?: Paginated<ProvideEarningRow> | ProvideEarningRow[];
    deliverymen?: DmOption[];
    delivery_men?: DmOption[];
    summary?: {
        paid_all_time?: number;
        paid_this_month?: number;
        payments_count?: number;
        recipients_count?: number;
        all?: { amount?: number; payments?: number; recipients?: number };
        month?: { amount?: number };
    };
    filters?: {
        search?: string;
    };
}

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; error?: string; errors?: Record<string, string[]> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.error) return data.error;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function getDm(row: ProvideEarningRow) {
    return row.deliveryman ?? row.delivery_man ?? null;
}

function getDmName(row: ProvideEarningRow): string {
    const dm = getDm(row);
    const full = `${dm?.f_name ?? ''} ${dm?.l_name ?? ''}`.trim();
    return full || `Deliveryman #${row.delivery_man_id}`;
}

function PayDmEarningsContent({
    earnings,
    provide_dm_earning,
    deliverymen,
    delivery_men,
    summary,
    filters,
}: PayDmEarningsProps) {
    const toast = useToast();
    const source = earnings ?? provide_dm_earning;
    const rows = unwrapRows(source);
    const pagination = source && !Array.isArray(source) ? source : null;

    const dmOptions = deliverymen ?? delivery_men ?? [];

    const [deliverymanId, setDeliverymanId] = useState(dmOptions[0]?.id ? String(dmOptions[0].id) : '');
    const [amount, setAmount] = useState('');
    const [method, setMethod] = useState('Cash');
    const [ref, setRef] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [balanceLoading, setBalanceLoading] = useState(false);
    const [balanceData, setBalanceData] = useState<DmBalanceSnapshot | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [search, setSearch] = useState(filters?.search ?? '');

    const fetchBalance = async (id: string) => {
        if (!id) {
            setBalanceData(null);
            return;
        }
        const local = dmOptions.find((d) => String(d.id) === id);
        if (local?.wallet) {
            const w = local.wallet;
            const bal = Math.max(
                0,
                Number(w.total_earning ?? 0) -
                    Number(w.total_withdrawn ?? 0) -
                    Number(w.pending_withdraw ?? 0) -
                    Number(w.collected_cash ?? 0),
            );
            setBalanceData({
                earning_balance: bal,
                cash_in_hand: w.collected_cash ?? 0,
                total_earning: w.total_earning ?? 0,
                total_withdrawn: w.total_withdrawn ?? 0,
                pending_withdraw: w.pending_withdraw ?? 0,
            });
        }

        setBalanceLoading(true);
        try {
            const { data } = await axios.get<DmBalanceSnapshot>(
                `/admin/transactions/account-transaction/account-data/deliveryman/${id}`,
            );
            setBalanceData(data);
        } catch {
            // Keep local wallet fallback if endpoint is unavailable
        } finally {
            setBalanceLoading(false);
        }
    };

    useEffect(() => {
        void fetchBalance(deliverymanId);
    }, [deliverymanId]);

    const payableBalance = Number(balanceData?.earning_balance ?? balanceData?.balance ?? 0);

    const kpi = useMemo(() => {
        const paidAll =
            summary?.paid_all_time ??
            summary?.all?.amount ??
            rows.reduce((a, r) => a + Number(r.amount || 0), 0);
        const paidMonth = summary?.paid_this_month ?? summary?.month?.amount ?? paidAll;
        const count = summary?.payments_count ?? summary?.all?.payments ?? pagination?.total ?? rows.length;
        const recipients =
            summary?.recipients_count ??
            summary?.all?.recipients ??
            new Set(rows.map((r) => r.delivery_man_id)).size;
        return { paidAll, paidMonth, count, recipients };
    }, [summary, rows, pagination]);

    const applySearch = (val: string, page?: number) => {
        router.get(
            '/admin/transactions/provide-deliveryman-earnings',
            { search: val || undefined, page },
            { preserveState: true, replace: true },
        );
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const amt = Number(amount || 0);
        if (!deliverymanId || !Number.isFinite(amt) || amt <= 0) {
            toast.error('Invalid payout', 'Select a deliveryman and enter a positive payout amount.');
            return;
        }
        if (balanceData && amt > payableBalance && payableBalance >= 0) {
            toast.error('Insufficient payable balance', `Available payable balance is ${formatCurrency(payableBalance)}.`);
            return;
        }

        setSubmitting(true);
        try {
            await axios.post('/admin/transactions/provide-deliveryman-earnings', {
                deliveryman_id: Number(deliverymanId),
                delivery_man_id: Number(deliverymanId),
                amount: amt,
                method: method.trim() || 'Cash',
                ref: ref.trim() || null,
            });
            toast.success('Payout recorded', `Paid ${formatCurrency(amt)} to deliveryman.`);
            setAmount('');
            setRef('');
            await fetchBalance(deliverymanId);
            router.reload();
        } catch (err) {
            toast.error('Payout failed', extractAxiosError(err, 'Unable to record deliveryman payout.'));
        } finally {
            setSubmitting(false);
        }
    };

    const exportUrl = (type: 'excel' | 'csv') => {
        const params = new URLSearchParams({ type });
        if (search.trim()) params.set('search', search.trim());
        return `/admin/transactions/export-deliveryman-earnings?${params.toString()}`;
    };

    const columns: ColumnDef<ProvideEarningRow>[] = [
        {
            id: 'id',
            header: 'Payment ID',
            accessor: (r) => <span className="font-mono text-xs font-semibold text-slate-700">#{r.id}</span>,
        },
        {
            id: 'deliveryman',
            header: 'Deliveryman',
            accessor: (r) => {
                const dm = getDm(r);
                const dmId = dm?.id ?? r.delivery_man_id;
                return (
                    <div>
                        <Link
                            href={`/admin/users/delivery-man/view/${dmId}`}
                            className="font-semibold text-slate-900 hover:text-teal-700"
                        >
                            {getDmName(r)}
                        </Link>
                        {dm?.phone && <p className="text-xs text-slate-500">{dm.phone}</p>}
                    </div>
                );
            },
        },
        {
            id: 'zone',
            header: 'Zone',
            accessor: (r) => <span className="text-xs text-slate-600">{getDm(r)?.zone?.name ?? '—'}</span>,
        },
        {
            id: 'amount',
            header: 'Paid Amount',
            align: 'right',
            accessor: (r) => (
                <span className="font-semibold tabular-nums text-teal-700">{formatCurrency(r.amount)}</span>
            ),
        },
        {
            id: 'method',
            header: 'Method & Ref',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{r.method ?? 'Cash'}</p>
                    {r.ref && <p className="text-slate-500 truncate max-w-[180px]">{r.ref}</p>}
                </div>
            ),
        },
        {
            id: 'created_at',
            header: 'Paid At',
            accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>,
        },
        {
            id: 'actions',
            header: 'Action',
            align: 'right',
            accessor: (r) => (
                <button
                    type="button"
                    onClick={() => setDeleteId(r.id)}
                    className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                    title="Delete payout entry"
                >
                    <Trash2 className="h-3.5 w-3.5" />
                </button>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {/* Summary Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Paid Out All Time</span>
                        <Wallet className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{formatCurrency(kpi.paidAll)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Paid This Month</span>
                        <Calendar className="h-4 w-4 text-sky-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-sky-700">{formatCurrency(kpi.paidMonth)}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Payments Recorded</span>
                        <Receipt className="h-4 w-4 text-emerald-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{kpi.count}</p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-slate-500">
                        <span>Deliverymen Paid</span>
                        <Users className="h-4 w-4 text-amber-600" />
                    </div>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900">{kpi.recipients}</p>
                </div>
            </div>

            {/* Pay DM Earnings Form + Wallet Lookup */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <form onSubmit={submit} className="lg:col-span-2">
                    <FormSection
                        title="Pay Deliveryman Earnings"
                        description="Disburse owed earnings directly to a panel-managed deliveryman outside the scheduled batch."
                        columns={2}
                    >
                        <FormField name="deliveryman_id" label="Deliveryman" required>
                            <select
                                id="deliveryman_id"
                                required
                                value={deliverymanId}
                                onChange={(e) => setDeliverymanId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            >
                                <option value="">Select deliveryman...</option>
                                {dmOptions.map((d) => (
                                    <option key={d.id} value={d.id}>
                                        {`${d.f_name ?? ''} ${d.l_name ?? ''}`.trim()}
                                        {d.phone ? ` (${d.phone})` : ''}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField
                            name="amount"
                            label="Payout Amount (S$)"
                            required
                            hint={balanceData ? `Payable balance: ${formatCurrency(payableBalance)}` : undefined}
                        >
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
                                placeholder="e.g. Cash, PayNow, Bank Transfer"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <FormField name="ref" label="Reference / Note (Optional)">
                            <input
                                id="ref"
                                type="text"
                                maxLength={191}
                                value={ref}
                                onChange={(e) => setRef(e.target.value)}
                                placeholder="e.g. Weekly settlement adjustment"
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
                                Pay Earnings
                            </button>
                        </div>
                    </FormSection>
                </form>

                {/* Live DM Wallet Card */}
                <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between">
                    <div>
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div className="flex items-center gap-2">
                                <Truck className="h-4 w-4 text-teal-700" />
                                <h3 className="text-sm font-semibold text-slate-900">Deliveryman Wallet</h3>
                            </div>
                            <button
                                type="button"
                                disabled={!deliverymanId || balanceLoading}
                                onClick={() => void fetchBalance(deliverymanId)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
                                title="Refresh wallet"
                            >
                                <RefreshCw className={`h-3.5 w-3.5 ${balanceLoading ? 'animate-spin text-teal-700' : ''}`} />
                            </button>
                        </div>

                        {!deliverymanId ? (
                            <p className="mt-4 text-xs text-slate-500">Select a deliveryman to view their wallet balance.</p>
                        ) : balanceData ? (
                            <div className="mt-4 space-y-3">
                                <div className="rounded-lg bg-teal-50/70 border border-teal-200 p-3">
                                    <p className="text-xs text-teal-800">Payable Withdrawable Balance</p>
                                    <p className="mt-1 text-2xl font-bold tabular-nums text-teal-900">
                                        {formatCurrency(payableBalance)}
                                    </p>
                                </div>
                                <dl className="space-y-2 text-xs">
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Total Earning</dt>
                                        <dd className="tabular-nums text-slate-900 font-semibold">
                                            {formatCurrency(balanceData.total_earning)}
                                        </dd>
                                    </div>
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Total Withdrawn</dt>
                                        <dd className="tabular-nums text-slate-700">{formatCurrency(balanceData.total_withdrawn)}</dd>
                                    </div>
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Pending Withdraw</dt>
                                        <dd className="tabular-nums text-slate-700">{formatCurrency(balanceData.pending_withdraw)}</dd>
                                    </div>
                                    <div className="flex justify-between">
                                        <dt className="text-slate-500">Cash in Hand (Owed)</dt>
                                        <dd className="tabular-nums text-amber-700 font-medium">
                                            {formatCurrency(balanceData.cash_in_hand ?? balanceData.collected_cash)}
                                        </dd>
                                    </div>
                                </dl>
                            </div>
                        ) : (
                            <p className="mt-4 text-xs text-slate-500">Loading wallet snapshot...</p>
                        )}
                    </div>

                    {balanceData && payableBalance > 0 && (
                        <button
                            type="button"
                            onClick={() => setAmount(payableBalance.toFixed(2))}
                            className="mt-4 w-full rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                            Fill Full Payable ({formatCurrency(payableBalance)})
                        </button>
                    )}
                </div>
            </div>

            {/* Payout Ledger */}
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search by deliveryman, method, or ref...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val, 1);
                    },
                }}
                toolbarSlot={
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
                }
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              lastPage: pagination.last_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Truck className="h-8 w-8" />,
                    title: 'No deliveryman payouts recorded',
                    description: 'Payments disbursed manually to deliverymen will appear here.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(open) => !open && setDeleteId(null)}
                title="Remove Payout Record?"
                description="Deleting this payout record will remove it from the ledger. Ensure accounting balances remain reconciled."
                confirmLabel="Delete Record"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId === null) return;
                    try {
                        await axios.delete(`/admin/transactions/provide-deliveryman-earnings/${deleteId}`);
                        toast.success('Payout record removed');
                        router.reload();
                    } catch (err) {
                        toast.error('Delete failed', extractAxiosError(err, 'Unable to remove payout record.'));
                    }
                }}
            />
        </div>
    );
}

export default function PayDmEarnings(props: PayDmEarningsProps) {
    return (
        <AdminShell
            title="Pay Deliveryman Earnings"
            subtitle="Hand over deliveryman earnings directly with live wallet balance lookup and payout ledger."
        >
            <Head title="Pay DM Earnings" />
            <PayDmEarningsContent {...props} />
        </AdminShell>
    );
}
