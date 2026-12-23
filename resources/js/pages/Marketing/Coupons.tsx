import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Download, Pencil, Plus, RefreshCw, TicketPercent, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

type CouponType = 'store_wise' | 'zone_wise' | 'free_delivery' | 'first_order' | 'pro_customer' | 'default';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface CouponRow {
    id: number;
    title: string;
    description?: string | null;
    code: string;
    coupon_type: CouponType | string;
    discount_type: 'percent' | 'amount' | string;
    discount: number;
    max_discount: number;
    min_purchase: number;
    limit: number | null;
    total_uses: number;
    start_date: string;
    expire_date: string;
    status: boolean;
    store_id?: number | null;
    data?: string | null;
    customer_id?: string | null;
    store?: { id: number; name: string } | null;
    translations?: TranslationEntry[];
}

interface CouponsProps {
    coupons: Paginated<CouponRow> | CouponRow[];
    stores?: Array<{ id: number; name: string }>;
    zones?: Array<{ id: number; name: string }>;
    customers?: Array<{ id: number; f_name?: string | null; l_name?: string | null; phone?: string | null }>;
    filters?: {
        search?: string;
        coupon_type?: string;
    };
}

const COUPON_TYPES: Array<{ value: CouponType; label: string }> = [
    { value: 'store_wise', label: 'Store Wise' },
    { value: 'zone_wise', label: 'Zone Wise' },
    { value: 'free_delivery', label: 'Free Delivery' },
    { value: 'first_order', label: 'First Order' },
    { value: 'pro_customer', label: 'Pro Customer' },
    { value: 'default', label: 'Default (All / Selected Customers)' },
];

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[]> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            if (first && data.errors[first]?.[0]) return data.errors[first][0];
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function generateRandomCode(length = 8): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < length; i += 1) {
        out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
}

function parseJsonIds(raw?: string | null): number[] {
    if (!raw) return [];
    try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return parsed.map((x) => Number(x)).filter((n) => Number.isFinite(n) && n > 0);
        }
    } catch {
        // ignore non-json
    }
    const single = Number(raw);
    return Number.isFinite(single) && single > 0 ? [single] : [];
}

function CouponsContent({ coupons, stores = [], zones = [], customers = [], filters }: CouponsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(coupons);
    const pagination = !Array.isArray(coupons) ? coupons : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [typeFilter, setTypeFilter] = useState(filters?.coupon_type ?? 'all');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [description, setDescription] = useState('');
    const [couponType, setCouponType] = useState<CouponType>('default');
    const [code, setCode] = useState(() => generateRandomCode());
    const [storeId, setStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [zoneIds, setZoneIds] = useState<number[]>([]);
    const [customerScope, setCustomerScope] = useState<'all' | 'selected'>('all');
    const [selectedCustomerIds, setSelectedCustomerIds] = useState<number[]>([]);
    const [limit, setLimit] = useState('1');
    const [startDate, setStartDate] = useState('');
    const [expireDate, setExpireDate] = useState('');
    const [discountType, setDiscountType] = useState<'percent' | 'amount'>('percent');
    const [discount, setDiscount] = useState('10');
    const [maxDiscount, setMaxDiscount] = useState('10');
    const [minPurchase, setMinPurchase] = useState('0');

    const applyFilters = (next: { search?: string; coupon_type?: string; page?: number }) => {
        const targetType = next.coupon_type ?? typeFilter;
        router.get(
            '/admin/coupon/add-new',
            {
                search: (next.search ?? search) || undefined,
                coupon_type: targetType !== 'all' ? targetType : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setDescription('');
        setCouponType('default');
        setCode(generateRandomCode());
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setZoneIds([]);
        setCustomerScope('all');
        setSelectedCustomerIds([]);
        setLimit('1');
        setStartDate('');
        setExpireDate('');
        setDiscountType('percent');
        setDiscount('10');
        setMaxDiscount('10');
        setMinPurchase('0');
    };

    const startEdit = (row: CouponRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.title;
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
            }
        });
        setTitles(map);
        setDescription(row.description ?? '');
        const cType = (row.coupon_type as CouponType) || 'default';
        setCouponType(cType);
        setCode(row.code);
        setStoreId(row.store_id ? String(row.store_id) : stores[0]?.id ? String(stores[0].id) : '');
        setZoneIds(cType === 'zone_wise' ? parseJsonIds(row.data) : []);
        const custIds = parseJsonIds(row.customer_id);
        setCustomerScope(custIds.length > 0 ? 'selected' : 'all');
        setSelectedCustomerIds(custIds);
        setLimit(String(row.limit ?? 1));
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setExpireDate(row.expire_date ? row.expire_date.slice(0, 10) : '');
        setDiscountType(row.discount_type === 'amount' ? 'amount' : 'percent');
        setDiscount(String(row.discount ?? 0));
        setMaxDiscount(String(row.max_discount ?? 0));
        setMinPurchase(String(row.min_purchase ?? 0));
    };

    const toggleZone = (id: number) => {
        setZoneIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const toggleCustomer = (id: number) => {
        setSelectedCustomerIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const handleGenerateCode = () => {
        setCode(generateRandomCode(8));
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Coupon title required', 'Enter a coupon title in the primary language tab.');
            return;
        }
        if (!code.trim()) {
            toast.error('Coupon code required', 'Enter or generate a unique coupon code.');
            return;
        }
        if (!startDate || !expireDate) {
            toast.error('Dates required', 'Select both start date and expiry date.');
            return;
        }
        if (expireDate < startDate) {
            toast.error('Invalid date range', 'Expiry date must be on or after the start date.');
            return;
        }
        if (couponType === 'store_wise' && !storeId) {
            toast.error('Store required', 'Select a store for this store-wise coupon.');
            return;
        }
        if (couponType === 'zone_wise' && zoneIds.length === 0) {
            toast.error('Zone required', 'Select at least one zone for this zone-wise coupon.');
            return;
        }
        if (couponType !== 'free_delivery' && Number(discount) <= 0) {
            toast.error('Invalid discount', 'Discount must be greater than 0.');
            return;
        }

        const payload = {
            title: defaultTitle,
            description: description.trim() || null,
            lang: locales.map((l) => l.code),
            title_translations: locales.map((l) => titles[l.code] ?? (l.code === primaryCode ? defaultTitle : '')),
            coupon_type: couponType,
            code: code.trim().toUpperCase(),
            store_id: couponType === 'store_wise' ? Number(storeId) : null,
            zone_ids: couponType === 'zone_wise' ? zoneIds : [],
            customer_ids:
                couponType === 'default' && customerScope === 'selected' ? selectedCustomerIds : ['all'],
            limit: couponType === 'first_order' ? 1 : Number(limit || 1),
            start_date: startDate,
            expire_date: expireDate,
            discount_type: couponType === 'free_delivery' ? 'amount' : discountType,
            discount: couponType === 'free_delivery' ? 0 : Number(discount || 0),
            max_discount: couponType !== 'free_delivery' && discountType === 'percent' ? Number(maxDiscount || 0) : 0,
            min_purchase: Number(minPurchase || 0),
        };

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/coupon/update/${editingId}`, payload);
                toast.success('Coupon updated', `${payload.code} saved.`);
            } else {
                await axios.post('/admin/coupon/store', payload);
                toast.success('Coupon created', `${payload.code} is ready.`);
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save coupon.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<CouponRow>[] = [
        {
            id: 'title',
            header: 'Coupon',
            accessor: (c) => (
                <div>
                    <p className="font-semibold text-slate-900">{c.title}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                            {c.code}
                        </span>
                        <span className="text-xs text-slate-500 capitalize">
                            {c.coupon_type.replace(/_/g, ' ')}
                        </span>
                        {c.store && <span className="text-xs text-teal-700">· {c.store.name}</span>}
                    </div>
                </div>
            ),
        },
        {
            id: 'discount',
            header: 'Discount',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    {c.coupon_type === 'free_delivery' ? (
                        <span className="font-semibold text-emerald-700">Free Delivery</span>
                    ) : (
                        <>
                            <p className="font-semibold text-slate-900">
                                {c.discount_type === 'percent' ? `${c.discount}%` : formatCurrency(c.discount)}
                            </p>
                            {c.discount_type === 'percent' && c.max_discount > 0 && (
                                <p className="text-slate-500">Max {formatCurrency(c.max_discount)}</p>
                            )}
                        </>
                    )}
                    <p className="text-slate-400">Min {formatCurrency(c.min_purchase)}</p>
                </div>
            ),
        },
        {
            id: 'usage',
            header: 'Usage',
            align: 'center',
            accessor: (c) => (
                <div className="text-xs tabular-nums">
                    <p className="font-semibold text-slate-800">{c.total_uses ?? 0} used</p>
                    <p className="text-slate-400">Limit {c.limit ?? '∞'}/user</p>
                </div>
            ),
        },
        {
            id: 'validity',
            header: 'Validity Window',
            accessor: (c) => (
                <div className="text-xs tabular-nums text-slate-600">
                    <p>{c.start_date?.slice(0, 10) || formatDateTime(c.start_date)}</p>
                    <p className="text-slate-400">to {c.expire_date?.slice(0, 10) || formatDateTime(c.expire_date)}</p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (c) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(c.status)}
                        label={`Toggle coupon ${c.code}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/coupon/status/${c.id}`, { status: next ? 1 : 0 });
                            toast.success('Coupon status updated', `${c.code} is now ${next ? 'Active' : 'Inactive'}.`);
                            router.reload();
                        }}
                    />
                    <StatusBadge status={c.status ? 'approved' : 'denied'} label={c.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (c) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(c)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit coupon"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(c.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete coupon"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Edit Coupon' : 'Create New Coupon'}
                    description="Configure promotional voucher rules, eligibility scope, and redemption caps."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField name={`title_${loc.code}`} label={`Coupon Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                    <input
                                        id={`title_${loc.code}`}
                                        type="text"
                                        value={titles[loc.code] ?? ''}
                                        onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                        placeholder="e.g. Weekend Grocery Saver"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="coupon_type" label="Coupon Type" required>
                        <select
                            id="coupon_type"
                            value={couponType}
                            onChange={(e) => setCouponType(e.target.value as CouponType)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                        >
                            {COUPON_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>
                                    {t.label}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="code" label="Coupon Code" required>
                        <div className="flex gap-2">
                            <input
                                id="code"
                                type="text"
                                required
                                maxLength={32}
                                value={code}
                                onChange={(e) => setCode(e.target.value.toUpperCase())}
                                placeholder="DAWOOD10"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-teal-700 focus:outline-none"
                            />
                            <button
                                type="button"
                                onClick={handleGenerateCode}
                                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                title="Generate random code"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                Generate
                            </button>
                        </div>
                    </FormField>

                    <FormField
                        name="limit"
                        label="Usage Limit Per User"
                        hint={couponType === 'first_order' ? 'Locked to 1 for first-order coupons.' : undefined}
                    >
                        <input
                            id="limit"
                            type="number"
                            min="1"
                            disabled={couponType === 'first_order'}
                            value={couponType === 'first_order' ? '1' : limit}
                            onChange={(e) => setLimit(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums disabled:bg-slate-100"
                        />
                    </FormField>

                    {couponType === 'store_wise' && (
                        <FormField name="store_id" label="Target Store" required>
                            <select
                                id="store_id"
                                value={storeId}
                                onChange={(e) => setStoreId(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                                <option value="">Select a store</option>
                                {stores.map((s) => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </FormField>
                    )}

                    {couponType === 'zone_wise' && (
                        <div className="md:col-span-3">
                            <p className="mb-2 text-xs font-medium text-slate-700">Applicable Singapore Zones *</p>
                            <div className="flex flex-wrap gap-2">
                                {zones.length === 0 ? (
                                    <span className="text-xs text-slate-400">No zones available.</span>
                                ) : (
                                    zones.map((z) => {
                                        const active = zoneIds.includes(z.id);
                                        return (
                                            <button
                                                key={z.id}
                                                type="button"
                                                onClick={() => toggleZone(z.id)}
                                                className={`rounded-lg border px-3 py-1.5 text-xs font-medium ${
                                                    active
                                                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                                                        : 'border-slate-200 bg-white text-slate-600'
                                                }`}
                                            >
                                                {z.name}
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}

                    {couponType === 'default' && customers.length > 0 && (
                        <div className="md:col-span-3 space-y-2">
                            <div className="flex flex-wrap items-center gap-4">
                                <p className="text-xs font-medium text-slate-700">Customer Eligibility:</p>
                                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={customerScope === 'all'}
                                        onChange={() => setCustomerScope('all')}
                                        className="text-teal-700 focus:ring-teal-700"
                                    />
                                    All Customers
                                </label>
                                <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={customerScope === 'selected'}
                                        onChange={() => setCustomerScope('selected')}
                                        className="text-teal-700 focus:ring-teal-700"
                                    />
                                    Selected Customers
                                </label>
                            </div>
                            {customerScope === 'selected' && (
                                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-slate-200 p-2">
                                    {customers.map((cust) => {
                                        const active = selectedCustomerIds.includes(cust.id);
                                        const label = `${cust.f_name ?? ''} ${cust.l_name ?? ''}`.trim() || cust.phone || `#${cust.id}`;
                                        return (
                                            <button
                                                key={cust.id}
                                                type="button"
                                                onClick={() => toggleCustomer(cust.id)}
                                                className={`rounded-md border px-2.5 py-1 text-xs ${
                                                    active
                                                        ? 'border-teal-700 bg-teal-50 font-semibold text-teal-900'
                                                        : 'border-slate-200 bg-white text-slate-600'
                                                }`}
                                            >
                                                {label}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    <FormField name="start_date" label="Start Date" required>
                        <input
                            id="start_date"
                            type="date"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="expire_date" label="Expire Date" required>
                        <input
                            id="expire_date"
                            type="date"
                            required
                            value={expireDate}
                            onChange={(e) => setExpireDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="min_purchase" label="Min Purchase (S$)" required>
                        <input
                            id="min_purchase"
                            type="number"
                            step="0.01"
                            min="0"
                            required
                            value={minPurchase}
                            onChange={(e) => setMinPurchase(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    {couponType !== 'free_delivery' && (
                        <>
                            <FormField name="discount_type" label="Discount Type" required>
                                <select
                                    id="discount_type"
                                    value={discountType}
                                    onChange={(e) => setDiscountType(e.target.value as 'percent' | 'amount')}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    <option value="percent">Percent (%)</option>
                                    <option value="amount">Fixed Amount (S$)</option>
                                </select>
                            </FormField>

                            <FormField
                                name="discount"
                                label={discountType === 'percent' ? 'Discount (%)' : 'Discount Amount (S$)'}
                                required
                            >
                                <input
                                    id="discount"
                                    type="number"
                                    step="0.01"
                                    min="0.01"
                                    max={discountType === 'percent' ? '100' : undefined}
                                    required
                                    value={discount}
                                    onChange={(e) => setDiscount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            {discountType === 'percent' && (
                                <FormField name="max_discount" label="Max Discount Cap (S$)">
                                    <input
                                        id="max_discount"
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={maxDiscount}
                                        onChange={(e) => setMaxDiscount(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                    />
                                </FormField>
                            )}
                        </>
                    )}

                    <FormField name="description" label="Internal / Terms Description" className="md:col-span-3">
                        <input
                            id="description"
                            type="text"
                            maxLength={255}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Optional terms shown to shoppers in the voucher drawer"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                            Cancel
                        </button>
                    )}
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                    >
                        <Plus className="h-4 w-4" />
                        {saving ? 'Saving...' : editingId ? 'Update Coupon' : 'Create Coupon'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search title or code...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={typeFilter}
                            onChange={(e) => {
                                setTypeFilter(e.target.value);
                                applyFilters({ coupon_type: e.target.value });
                            }}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="all">All Coupon Types</option>
                            {COUPON_TYPES.map((t) => (
                                <option key={t.value} value={t.value}>
                                    {t.label}
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/coupon/export/xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export XLSX
                        </a>
                    </div>
                }
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (p) => applyFilters({ page: p }),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <TicketPercent className="h-8 w-8" />,
                    title: 'No coupons created yet',
                    description: 'Create store-wise, zone-wise, free delivery, or ProCustomer promo codes above.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Coupon"
                description="Are you sure you want to permanently delete this coupon? Customers will no longer be able to redeem it."
                confirmLabel="Delete Coupon"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/coupon/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Coupon deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Coupons(props: CouponsProps) {
    return (
        <AdminShell
            title="Coupons & Promo Codes"
            subtitle="Manage discount vouchers across stores, Singapore delivery zones, free delivery, and ProCustomer tiers."
        >
            <Head title="Coupons" />
            <CouponsContent {...props} />
        </AdminShell>
    );
}
