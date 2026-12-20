import { Head, Link, router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    BadgePercent,
    Banknote,
    Clock,
    CreditCard,
    Download,
    MessageSquare,
    Package,
    Pencil,
    ShoppingBag,
    Star,
    Trash2,
    Wallet,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

type TabKey =
    | 'overview'
    | 'order'
    | 'item'
    | 'settings'
    | 'discount'
    | 'transaction'
    | 'reviews'
    | 'conversations'
    | 'disbursements'
    | 'business_plan';

interface OrderRow {
    id: number;
    order_status: string;
    order_amount: number;
    payment_status?: string;
    created_at?: string | null;
    customer?: { f_name?: string | null; l_name?: string | null } | null;
}

interface ItemRow {
    id: number;
    name: string;
    price: number;
    stock?: number | null;
    status: boolean;
}

interface ScheduleRow {
    id: number;
    day: number;
    opening_time: string;
    closing_time: string;
}

interface TxRow {
    id: number;
    order_id?: number | null;
    amount?: number | null;
    order_amount?: number | null;
    admin_commission?: number | null;
    store_amount?: number | null;
    received_by?: string | null;
    status?: string | null;
    created_at?: string | null;
}

interface ReviewRow {
    id: number;
    item_id?: number | null;
    rating: number;
    comment?: string | null;
    created_at?: string | null;
}

interface ConversationRow {
    id: number;
    unread_message_count?: number;
    last_message_time?: string | null;
    sender_type?: string;
    receiver_type?: string;
}

interface DisbursementRow {
    id: number;
    amount?: number;
    approved?: number;
    status?: string;
    transaction_note?: string | null;
    created_at?: string | null;
}

interface SubscriptionRow {
    id: number;
    package_id: number;
    expiry_date?: string | null;
    status: boolean;
    is_trial?: boolean;
    max_order?: string | number | null;
    max_product?: string | number | null;
    total_package_renewed?: number;
}

interface StoreDetail {
    id: number;
    name: string;
    phone: string;
    email?: string | null;
    address?: string | null;
    status: boolean;
    delivery: boolean;
    take_away: boolean;
    schedule_order: boolean;
    pos_system?: boolean;
    self_delivery_system?: boolean;
    minimum_order?: number | null;
    comission?: number | null;
    delivery_time?: string | null;
    store_business_model?: string | null;
    approval_status?: string;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string; module_type: string } | null;
    vendor?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    wallet?: {
        total_earning?: number;
        total_withdrawn?: number;
        pending_withdraw?: number;
        collected_cash?: number;
    } | null;
    package?: { id: number; package_name: string; price: number; validity: number } | null;
    schedules?: ScheduleRow[];
}

interface StoreShowProps {
    store: StoreDetail;
    discount?: {
        id: number;
        start_date: string;
        end_date: string;
        start_time: string;
        end_time: string;
        min_purchase: number;
        max_discount: number;
        discount: number;
        discount_type: string;
    } | null;
    subscriptions?: SubscriptionRow[];
    orders?: Paginated<OrderRow> | OrderRow[];
    items?: Paginated<ItemRow> | ItemRow[];
    reviews?: Paginated<ReviewRow> | ReviewRow[];
    transactions?: Paginated<TxRow> | TxRow[];
    withdraws?: Paginated<DisbursementRow> | DisbursementRow[];
    cashTransactions?: Paginated<TxRow> | TxRow[];
    conversations?: Paginated<ConversationRow> | ConversationRow[];
    tab?: string;
    stats?: {
        total_orders?: number;
        delivered_orders?: number;
        total_items?: number;
        total_reviews?: number;
    };
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function parseDeliveryTime(raw?: string | null) {
    const m = raw?.match(/(\d+)\s*-\s*(\d+)\s*(\w*)/);
    return { min: m?.[1] ?? '20', max: m?.[2] ?? '40', unit: m?.[3] || 'min' };
}

function StoreShowContent({
    store,
    discount,
    subscriptions = [],
    orders,
    items,
    reviews,
    transactions,
    withdraws,
    conversations,
    tab = 'overview',
    stats,
}: StoreShowProps) {
    const toast = useToast();
    const validTab = (
        ['overview', 'order', 'item', 'settings', 'discount', 'transaction', 'reviews', 'conversations', 'disbursements', 'business_plan'] as const
    ).includes(tab as TabKey)
        ? (tab as TabKey)
        : 'overview';
    const [activeTab, setActiveTab] = useState<TabKey>(validTab);
    const [clearDiscountOpen, setClearDiscountOpen] = useState(false);

    const parsedTime = parseDeliveryTime(store.delivery_time);

    const orderRows = unwrapRows(orders);
    const itemRows = unwrapRows(items);
    const scheduleRows = store.schedules ?? [];
    const txRows = unwrapRows(transactions);
    const reviewRows = unwrapRows(reviews);
    const conversationRows = unwrapRows(conversations);
    const disbursementRows = unwrapRows(withdraws);

    const settingsForm = useForm({
        name: store.name,
        phone: store.phone,
        zone_id: store.zone?.id ? String(store.zone.id) : '1',
        minimum_order: String(store.minimum_order ?? 0),
        minimum_delivery_time: parsedTime.min,
        maximum_delivery_time: parsedTime.max,
        delivery_time_type: parsedTime.unit,
    });

    const slotForm = useForm({
        day: '1',
        opening_time: '09:00',
        closing_time: '22:00',
    });

    const discountForm = useForm({
        start_date: discount?.start_date ? String(discount.start_date).slice(0, 10) : '',
        end_date: discount?.end_date ? String(discount.end_date).slice(0, 10) : '',
        start_time: discount?.start_time ? String(discount.start_time).slice(0, 5) : '00:00',
        end_time: discount?.end_time ? String(discount.end_time).slice(0, 5) : '23:59',
        min_purchase: String(discount?.min_purchase ?? 0),
        max_discount: String(discount?.max_discount ?? 0),
        discount: String(discount?.discount ?? 10),
        discount_type: discount?.discount_type ?? 'percent',
    });

    const commissionForm = useForm({
        name: store.name,
        phone: store.phone,
        zone_id: store.zone?.id ? String(store.zone.id) : '1',
        comission: String(store.comission ?? 10),
    });

    const toggleField = async (field: string, next: boolean) => {
        try {
            await axios.post(`/admin/store/toggle/${store.id}/${field}`, { value: next ? 1 : 0 });
            toast.success('Updated', `${field.replace(/_/g, ' ')} updated.`);
            router.reload();
        } catch (err) {
            throw new Error(extractAxiosError(err, 'Unable to update setting.'));
        }
    };

    const submitSettings = (e: FormEvent) => {
        e.preventDefault();
        settingsForm.transform((data) => ({
            name: data.name,
            phone: data.phone,
            zone_id: data.zone_id,
            minimum_order: data.minimum_order,
            delivery_time: `${data.minimum_delivery_time}-${data.maximum_delivery_time} ${data.delivery_time_type}`,
        }));
        settingsForm.post(`/admin/store/update/${store.id}`, {
            preserveScroll: true,
            onSuccess: () => toast.success('Store settings saved'),
        });
    };

    const submitSchedule = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await axios.post(`/admin/store/schedule/${store.id}`, slotForm.data);
            toast.success('Schedule added');
            router.reload();
        } catch (err) {
            toast.error('Schedule error', extractAxiosError(err, 'Could not add schedule slot.'));
        }
    };

    const submitDiscount = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await axios.post(`/admin/store/discount/${store.id}`, discountForm.data);
            toast.success('Discount updated', 'Store-wide promotional discount saved.');
            router.reload();
        } catch (err) {
            toast.error('Discount error', extractAxiosError(err, 'Unable to save discount.'));
        }
    };

    const tabs: Array<{ key: TabKey; label: string }> = [
        { key: 'overview', label: 'Overview' },
        { key: 'order', label: `Orders (${stats?.total_orders ?? orderRows.length})` },
        { key: 'item', label: `Items (${stats?.total_items ?? itemRows.length})` },
        { key: 'settings', label: 'Settings & Schedules' },
        { key: 'discount', label: 'Discounts' },
        { key: 'transaction', label: `Transactions (${txRows.length})` },
        { key: 'reviews', label: `Reviews (${stats?.total_reviews ?? reviewRows.length})` },
        { key: 'conversations', label: `Conversations (${conversationRows.length})` },
        { key: 'disbursements', label: `Disbursements (${disbursementRows.length})` },
        { key: 'business_plan', label: 'Subscriptions' },
    ];

    const orderColumns: ColumnDef<OrderRow>[] = [
        {
            id: 'id',
            header: 'Order #',
            accessor: (o) => (
                <Link href={`/admin/order/details/${o.id}`} className="font-semibold text-teal-700 hover:underline">
                    #{o.id}
                </Link>
            ),
        },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (o) => <span className="tabular-nums font-medium">{formatCurrency(o.order_amount)}</span>,
        },
        { id: 'status', header: 'Status', accessor: (o) => <StatusBadge status={o.order_status} /> },
        { id: 'date', header: 'Date', accessor: (o) => <span className="text-xs text-slate-500">{formatDateTime(o.created_at)}</span> },
    ];

    const itemColumns: ColumnDef<ItemRow>[] = [
        { id: 'name', header: 'Item', accessor: (i) => <span className="font-medium text-slate-900">{i.name}</span> },
        { id: 'price', header: 'Price', align: 'right', accessor: (i) => <span className="tabular-nums">{formatCurrency(i.price)}</span> },
        { id: 'stock', header: 'Stock', align: 'center', accessor: (i) => <span className="tabular-nums">{i.stock ?? '∞'}</span> },
        { id: 'status', header: 'Status', accessor: (i) => <StatusBadge status={i.status ? 'online' : 'offline'} label={i.status ? 'Active' : 'Hidden'} /> },
    ];

    const txColumns: ColumnDef<TxRow>[] = [
        { id: 'id', header: 'ID', accessor: (t) => `#${t.id}` },
        { id: 'order', header: 'Order', accessor: (t) => (t.order_id ? `#${t.order_id}` : '—') },
        {
            id: 'amount',
            header: 'Store Net',
            align: 'right',
            accessor: (t) => <span className="tabular-nums font-semibold">{formatCurrency(t.store_amount ?? t.amount ?? t.order_amount ?? 0)}</span>,
        },
        {
            id: 'commission',
            header: 'Commission',
            align: 'right',
            accessor: (t) => <span className="tabular-nums text-slate-500">{formatCurrency(t.admin_commission ?? 0)}</span>,
        },
        { id: 'received_by', header: 'Received By', accessor: (t) => <span className="capitalize text-xs">{t.received_by ?? '—'}</span> },
        { id: 'date', header: 'Date', accessor: (t) => <span className="text-xs text-slate-500">{formatDateTime(t.created_at)}</span> },
    ];

    const reviewColumns: ColumnDef<ReviewRow>[] = [
        { id: 'item', header: 'Item', accessor: (r) => (r.item_id ? `Item #${r.item_id}` : 'Store Review') },
        {
            id: 'rating',
            header: 'Rating',
            accessor: (r) => (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {r.rating} / 5
                </span>
            ),
        },
        { id: 'comment', header: 'Comment', accessor: (r) => <span className="text-xs text-slate-600">{r.comment || '—'}</span> },
        { id: 'date', header: 'Date', accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span> },
    ];

    const conversationColumns: ColumnDef<ConversationRow>[] = [
        { id: 'id', header: 'Thread', accessor: (c) => `Conversation #${c.id}` },
        { id: 'parties', header: 'Types', accessor: (c) => `${c.sender_type ?? ''} ↔ ${c.receiver_type ?? ''}` },
        { id: 'unread', header: 'Unread', align: 'center', accessor: (c) => <span className="tabular-nums font-semibold">{c.unread_message_count ?? 0}</span> },
        { id: 'time', header: 'Updated', accessor: (c) => <span className="text-xs text-slate-500">{formatDateTime(c.last_message_time)}</span> },
    ];

    const disbursementColumns: ColumnDef<DisbursementRow>[] = [
        { id: 'id', header: 'Request #', accessor: (d) => `#${d.id}` },
        {
            id: 'amount',
            header: 'Amount',
            align: 'right',
            accessor: (d) => <span className="tabular-nums font-semibold">{formatCurrency(d.amount ?? 0)}</span>,
        },
        { id: 'note', header: 'Note', accessor: (d) => d.transaction_note ?? 'Withdrawal' },
        {
            id: 'status',
            header: 'Status',
            accessor: (d) => (
                <StatusBadge
                    status={d.approved === 1 ? 'approved' : d.approved === 2 ? 'denied' : d.status ?? 'pending'}
                />
            ),
        },
        { id: 'date', header: 'Created', accessor: (d) => <span className="text-xs text-slate-500">{formatDateTime(d.created_at)}</span> },
    ];

    const latestSub = subscriptions[0] ?? null;

    return (
        <div className="space-y-5">
            {/* Store Header Card */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                    <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-teal-700 text-lg font-bold text-white">
                        {(store.name?.[0] ?? 'S').toUpperCase()}
                    </div>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <h2 className="text-lg font-bold text-slate-900">{store.name}</h2>
                            <StatusBadge status={store.status ? 'online' : 'offline'} label={store.status ? 'Live' : 'Paused'} />
                            {store.approval_status && <StatusBadge status={store.approval_status} />}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                            {store.phone} · {store.email ?? '—'} · Zone: {store.zone?.name ?? '—'} · Module:{' '}
                            {store.module?.module_name ?? '—'}
                        </p>
                        {store.vendor && (
                            <p className="mt-0.5 text-xs text-slate-500">
                                Vendor Owner:{' '}
                                <Link href={`/admin/users/vendor/view/${store.vendor.id}`} className="font-medium text-teal-700 hover:underline">
                                    {store.vendor.f_name} {store.vendor.l_name ?? ''}
                                </Link>
                            </p>
                        )}
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                        <span className="text-xs font-medium text-slate-700">Store Active:</span>
                        <StatusToggle
                            checked={Boolean(store.status)}
                            label={`Toggle status for ${store.name}`}
                            onToggle={async (next) => {
                                try {
                                    await axios.post(`/admin/store/status/${store.id}`, { status: next ? 1 : 0 });
                                    toast.success('Store status updated');
                                    router.reload();
                                } catch (err) {
                                    throw new Error(extractAxiosError(err, 'Unable to update store status.'));
                                }
                            }}
                        />
                    </div>
                    <Link
                        href={`/admin/store/edit/${store.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit Store
                    </Link>
                </div>
            </div>

            {/* 10-Tab Strip */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2">
                {tabs.map((t) => (
                    <button
                        key={t.key}
                        type="button"
                        onClick={() => setActiveTab(t.key)}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                            activeTab === t.key
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            {/* 1. Overview */}
            {activeTab === 'overview' && (
                <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Total Orders</span>
                                <ShoppingBag className="h-4 w-4 text-teal-700" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {stats?.total_orders ?? orderRows.length}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">Delivered: {stats?.delivered_orders ?? 0}</p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Wallet Earnings</span>
                                <Wallet className="h-4 w-4 text-emerald-600" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {formatCurrency(store.wallet?.total_earning ?? 0)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                                Withdrawn: {formatCurrency(store.wallet?.total_withdrawn ?? 0)}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Cash Collected</span>
                                <Banknote className="h-4 w-4 text-amber-600" />
                            </div>
                            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                                {formatCurrency(store.wallet?.collected_cash ?? 0)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                                Pending withdraw: {formatCurrency(store.wallet?.pending_withdraw ?? 0)}
                            </p>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                            <div className="flex items-center justify-between text-xs text-slate-500">
                                <span>Business Plan</span>
                                <CreditCard className="h-4 w-4 text-sky-600" />
                            </div>
                            <p className="mt-2 text-lg font-bold capitalize text-slate-900">
                                {store.store_business_model ?? 'Commission'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                                {store.store_business_model === 'subscription'
                                    ? store.package?.package_name ?? 'Subscription Active'
                                    : `${store.comission ?? 10}% Commission`}
                            </p>
                        </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                        <h3 className="text-sm font-semibold text-slate-900 mb-3">Store Address & Operational Snapshot</h3>
                        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                            <div>
                                <dt className="text-slate-500">Address</dt>
                                <dd className="mt-1 font-medium text-slate-800">{store.address ?? '—'}</dd>
                            </div>
                            <div>
                                <dt className="text-slate-500">Delivery Window</dt>
                                <dd className="mt-1 font-medium text-slate-800">{store.delivery_time ?? '20-40 min'}</dd>
                            </div>
                            <div>
                                <dt className="text-slate-500">Minimum Order</dt>
                                <dd className="mt-1 font-medium text-slate-800">{formatCurrency(store.minimum_order ?? 0)}</dd>
                            </div>
                        </dl>
                    </div>
                </div>
            )}

            {/* 2. Orders */}
            {activeTab === 'order' && (
                <DataTable
                    columns={orderColumns}
                    data={orderRows}
                    emptyState={{ icon: <ShoppingBag className="h-8 w-8" />, title: 'No orders yet' }}
                />
            )}

            {/* 3. Items */}
            {activeTab === 'item' && (
                <DataTable
                    columns={itemColumns}
                    data={itemRows}
                    emptyState={{ icon: <Package className="h-8 w-8" />, title: 'No catalog items found' }}
                />
            )}

            {/* 4. Settings & Schedules */}
            {activeTab === 'settings' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="space-y-5">
                        <FormSection title="Operational Channel Switches" columns={1}>
                            {(
                                [
                                    { key: 'delivery', label: 'Delivery Service', checked: store.delivery },
                                    { key: 'take_away', label: 'Take Away / Self-Pickup', checked: store.take_away },
                                    { key: 'schedule_order', label: 'Scheduled Orders', checked: store.schedule_order },
                                    { key: 'self_delivery_system', label: 'Self-Delivery System', checked: store.self_delivery_system },
                                    { key: 'pos_system', label: 'POS Terminal', checked: store.pos_system },
                                ] as const
                            ).map((item) => (
                                <div key={item.key} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                                    <span className="text-sm font-medium text-slate-800">{item.label}</span>
                                    <StatusToggle
                                        checked={Boolean(item.checked)}
                                        label={item.label}
                                        onToggle={(next) => toggleField(item.key, next)}
                                    />
                                </div>
                            ))}
                        </FormSection>

                        <form onSubmit={submitSettings}>
                            <FormSection title="Order & Delivery Parameters" columns={3}>
                                <FormField name="minimum_order" label="Minimum Order (S$)">
                                    <input
                                        id="minimum_order"
                                        type="number"
                                        step="0.01"
                                        value={settingsForm.data.minimum_order}
                                        onChange={(e) => settingsForm.setData('minimum_order', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="minimum_delivery_time" label="Min Delivery Time">
                                    <input
                                        id="minimum_delivery_time"
                                        type="number"
                                        value={settingsForm.data.minimum_delivery_time}
                                        onChange={(e) => settingsForm.setData('minimum_delivery_time', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <FormField name="maximum_delivery_time" label="Max Delivery Time">
                                    <input
                                        id="maximum_delivery_time"
                                        type="number"
                                        value={settingsForm.data.maximum_delivery_time}
                                        onChange={(e) => settingsForm.setData('maximum_delivery_time', e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                    />
                                </FormField>
                                <div className="md:col-span-3 flex justify-end">
                                    <button
                                        type="submit"
                                        disabled={settingsForm.processing}
                                        className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                                    >
                                        Save Settings
                                    </button>
                                </div>
                            </FormSection>
                        </form>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-900">Store Opening Schedules</h3>
                                <p className="text-xs text-slate-500">Weekly operating hours for customer storefront.</p>
                            </div>
                            <Clock className="h-4 w-4 text-teal-700" />
                        </div>

                        <form onSubmit={submitSchedule} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-end">
                            <FormField name="sched_day" label="Day">
                                <select
                                    id="sched_day"
                                    value={slotForm.data.day}
                                    onChange={(e) => slotForm.setData('day', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                >
                                    {DAYS.map((d, i) => (
                                        <option key={d} value={i}>
                                            {d}
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                            <FormField name="opening_time" label="Open">
                                <input
                                    id="opening_time"
                                    type="time"
                                    value={slotForm.data.opening_time}
                                    onChange={(e) => slotForm.setData('opening_time', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                />
                            </FormField>
                            <FormField name="closing_time" label="Close">
                                <input
                                    id="closing_time"
                                    type="time"
                                    value={slotForm.data.closing_time}
                                    onChange={(e) => slotForm.setData('closing_time', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                />
                            </FormField>
                            <button
                                type="submit"
                                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                                Add Slot
                            </button>
                        </form>

                        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                            {scheduleRows.length === 0 ? (
                                <p className="p-4 text-center text-xs text-slate-500">No store schedule slots added yet.</p>
                            ) : (
                                scheduleRows.map((slot) => (
                                    <div key={slot.id} className="flex items-center justify-between px-3 py-2 text-xs">
                                        <span className="font-medium text-slate-800">{DAYS[slot.day] ?? `Day ${slot.day}`}</span>
                                        <span className="tabular-nums text-slate-600">
                                            {slot.opening_time} – {slot.closing_time}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                await axios.delete(`/admin/store/schedule/${slot.id}`);
                                                toast.success('Schedule removed');
                                                router.reload();
                                            }}
                                            className="text-rose-600 hover:text-rose-700"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 5. Discounts */}
            {activeTab === 'discount' && (
                <form onSubmit={submitDiscount} className="space-y-4">
                    <FormSection
                        title="Store-Wide Discount Campaign"
                        description="Applies a percentage discount across eligible catalog items for this store."
                        columns={3}
                    >
                        <FormField name="discount" label="Discount (%)" required>
                            <input
                                id="discount"
                                type="number"
                                min="1"
                                max="100"
                                value={discountForm.data.discount}
                                onChange={(e) => discountForm.setData('discount', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="min_purchase" label="Min Purchase (S$)">
                            <input
                                id="min_purchase"
                                type="number"
                                step="0.01"
                                value={discountForm.data.min_purchase}
                                onChange={(e) => discountForm.setData('min_purchase', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="max_discount" label="Max Discount Cap (S$)">
                            <input
                                id="max_discount"
                                type="number"
                                step="0.01"
                                value={discountForm.data.max_discount}
                                onChange={(e) => discountForm.setData('max_discount', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="start_date" label="Start Date" required>
                            <input
                                id="start_date"
                                type="date"
                                required
                                value={discountForm.data.start_date}
                                onChange={(e) => discountForm.setData('start_date', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                        <FormField name="end_date" label="End Date" required>
                            <input
                                id="end_date"
                                type="date"
                                required
                                value={discountForm.data.end_date}
                                onChange={(e) => discountForm.setData('end_date', e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>
                        <div className="grid grid-cols-2 gap-2">
                            <FormField name="start_time" label="Start Time">
                                <input
                                    id="start_time"
                                    type="time"
                                    value={discountForm.data.start_time}
                                    onChange={(e) => discountForm.setData('start_time', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="end_time" label="End Time">
                                <input
                                    id="end_time"
                                    type="time"
                                    value={discountForm.data.end_time}
                                    onChange={(e) => discountForm.setData('end_time', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                                />
                            </FormField>
                        </div>
                        <div className="md:col-span-3 flex items-center justify-end gap-2 pt-2">
                            {discount && (
                                <button
                                    type="button"
                                    onClick={() => setClearDiscountOpen(true)}
                                    className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                >
                                    Clear Active Discount
                                </button>
                            )}
                            <button
                                type="submit"
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                                <BadgePercent className="h-3.5 w-3.5" />
                                Save Store Discount
                            </button>
                        </div>
                    </FormSection>
                </form>
            )}

            {/* 6. Transactions */}
            {activeTab === 'transaction' && (
                <DataTable
                    columns={txColumns}
                    data={txRows}
                    toolbarSlot={
                        <a
                            href="/admin/store/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
                        </a>
                    }
                    emptyState={{ icon: <Wallet className="h-8 w-8" />, title: 'No transactions recorded' }}
                />
            )}

            {/* 7. Reviews */}
            {activeTab === 'reviews' && (
                <DataTable
                    columns={reviewColumns}
                    data={reviewRows}
                    emptyState={{ icon: <Star className="h-8 w-8" />, title: 'No customer reviews yet' }}
                />
            )}

            {/* 8. Conversations */}
            {activeTab === 'conversations' && (
                <DataTable
                    columns={conversationColumns}
                    data={conversationRows}
                    emptyState={{ icon: <MessageSquare className="h-8 w-8" />, title: 'No store conversations' }}
                />
            )}

            {/* 9. Disbursements */}
            {activeTab === 'disbursements' && (
                <DataTable
                    columns={disbursementColumns}
                    data={disbursementRows}
                    emptyState={{ icon: <Banknote className="h-8 w-8" />, title: 'No disbursements or withdrawals yet' }}
                />
            )}

            {/* 10. Subscriptions / Business Plan */}
            {activeTab === 'business_plan' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-900">Active Subscription / Plan</h3>
                                <p className="text-xs text-slate-500">
                                    Current Model: <strong className="capitalize">{store.store_business_model ?? 'commission'}</strong>
                                </p>
                            </div>
                            <StatusBadge
                                status={latestSub?.status ? 'approved' : 'pending'}
                                label={latestSub?.status ? 'Active Plan' : 'Commission'}
                            />
                        </div>

                        {latestSub ? (
                            <dl className="grid grid-cols-2 gap-4 text-xs">
                                <div>
                                    <dt className="text-slate-500">Package</dt>
                                    <dd className="mt-1 font-semibold text-slate-900">
                                        {store.package?.package_name ?? `Package #${latestSub.package_id}`}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-slate-500">Expiry Date</dt>
                                    <dd className="mt-1 font-semibold text-slate-900">{formatDateTime(latestSub.expiry_date)}</dd>
                                </div>
                                <div>
                                    <dt className="text-slate-500">Order Limit</dt>
                                    <dd className="mt-1 text-slate-800">{latestSub.max_order ?? 'Unlimited'}</dd>
                                </div>
                                <div>
                                    <dt className="text-slate-500">Product Limit</dt>
                                    <dd className="mt-1 text-slate-800">{latestSub.max_product ?? 'Unlimited'}</dd>
                                </div>
                            </dl>
                        ) : (
                            <p className="text-xs text-slate-500">This store currently operates on the Commission model.</p>
                        )}
                    </div>

                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            commissionForm.post(`/admin/store/update/${store.id}`, {
                                onSuccess: () => toast.success('Commission rate updated'),
                            });
                        }}
                    >
                        <FormSection title="Store Commission Rate" columns={1}>
                            <FormField name="comission" label="Commission Rate (%)">
                                <input
                                    id="comission"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    value={commissionForm.data.comission}
                                    onChange={(e) => commissionForm.setData('comission', e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                                >
                                    Save Commission Rate
                                </button>
                            </div>
                        </FormSection>
                    </form>
                </div>
            )}

            <ConfirmModal
                open={clearDiscountOpen}
                onOpenChange={setClearDiscountOpen}
                title="Clear Store Discount"
                description={`Remove the active store-wide discount from ${store.name}?`}
                confirmLabel="Clear Discount"
                tone="danger"
                onConfirm={async () => {
                    router.delete(`/admin/store/discount/${store.id}`);
                }}
            />
        </div>
    );
}

export default function Show(props: StoreShowProps) {
    return (
        <AdminShell
            title={`${props.store.name} — Store 360`}
            subtitle="Complete operational control across orders, catalog, schedules, discounts, financials, reviews, and subscription plan."
            actions={
                <Link
                    href="/admin/store/list"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Stores
                </Link>
            }
        >
            <Head title={`${props.store.name} - Store 360`} />
            <StoreShowContent {...props} />
        </AdminShell>
    );
}
