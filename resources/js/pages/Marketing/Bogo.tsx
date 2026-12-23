import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { CheckCircle2, Download, Gift, Pencil, Plus, Store, Trash2, X, XCircle } from 'lucide-react';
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

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface BogoItemLine {
    id?: number;
    item_id: number;
    type: 'buy' | 'get';
    quantity: number;
    item_name?: string;
    price?: number;
}

interface BogoStoreEnrollment {
    id: number;
    bogo_offer_id: number;
    store_id: number;
    status: 'pending' | 'approved' | 'rejected' | string;
    bundle_price?: number | null;
    rejection_reason?: string | null;
    store?: { id: number; name: string } | null;
    items?: BogoItemLine[];
}

interface BogoOfferRow {
    id: number;
    title: string;
    description?: string | null;
    image?: string | null;
    image_full_url?: string | null;
    buy_qty: number;
    get_qty: number;
    start_date: string;
    end_date: string;
    usage_limit_total?: number | null;
    usage_limit_per_customer?: number | null;
    total_uses: number;
    order_types?: string[] | null;
    status: boolean;
    enrollments?: BogoStoreEnrollment[];
    stores_count?: number;
    translations?: TranslationEntry[];
}

interface BogoProps {
    offers: Paginated<BogoOfferRow> | BogoOfferRow[];
    stores?: Array<{ id: number; name: string }>;
    storeItems?: Array<{ id: number; store_id: number; name: string; price: number }>;
    filters?: {
        search?: string;
    };
}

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

function BogoContent({ offers, stores = [], storeItems = [], filters }: BogoProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(offers);
    const pagination = !Array.isArray(offers) ? offers : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [titles, setTitles] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [buyQty, setBuyQty] = useState('1');
    const [getQty, setGetQty] = useState('1');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [usageTotal, setUsageTotal] = useState('');
    const [usagePerCustomer, setUsagePerCustomer] = useState('1');
    const [orderTypes, setOrderTypes] = useState<string[]>(['delivery', 'take_away']);
    const [imageFile, setImageFile] = useState<File | null>(null);

    // Store enrollment & Buy/Get configuration modal
    const [enrollOffer, setEnrollOffer] = useState<BogoOfferRow | null>(null);
    const [enrollStoreId, setEnrollStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [buyLines, setBuyLines] = useState<Array<{ item_id: string; quantity: number }>>([{ item_id: '', quantity: 1 }]);
    const [getLines, setGetLines] = useState<Array<{ item_id: string; quantity: number }>>([{ item_id: '', quantity: 1 }]);
    const [bundlePrice, setBundlePrice] = useState('');
    const [enrollBusy, setEnrollBusy] = useState(false);

    const filteredStoreItems = useMemo(() => {
        if (!enrollStoreId) return storeItems;
        return storeItems.filter((it) => String(it.store_id) === enrollStoreId);
    }, [storeItems, enrollStoreId]);

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/bogo-offer', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const toggleOrderType = (val: string) => {
        setOrderTypes((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
    };

    const resetForm = () => {
        setEditingId(null);
        setTitles({});
        setDescriptions({});
        setBuyQty('1');
        setGetQty('1');
        setStartDate('');
        setEndDate('');
        setUsageTotal('');
        setUsagePerCustomer('1');
        setOrderTypes(['delivery', 'take_away']);
        setImageFile(null);
    };

    const startEdit = (row: BogoOfferRow) => {
        setEditingId(row.id);
        const titleMap: Record<string, string> = {};
        const descMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                titleMap[loc.code] = row.title;
                descMap[loc.code] = row.description ?? '';
            } else {
                titleMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'title')?.value ?? '';
                descMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setTitles(titleMap);
        setDescriptions(descMap);
        setBuyQty(String(row.buy_qty ?? 1));
        setGetQty(String(row.get_qty ?? 1));
        setStartDate(row.start_date ? row.start_date.slice(0, 16) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 16) : '');
        setUsageTotal(row.usage_limit_total ? String(row.usage_limit_total) : '');
        setUsagePerCustomer(row.usage_limit_per_customer ? String(row.usage_limit_per_customer) : '');
        setOrderTypes(row.order_types && row.order_types.length > 0 ? row.order_types : ['delivery']);
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultTitle = (titles[primaryCode] ?? '').trim();

        if (!defaultTitle) {
            toast.error('Offer title required', 'Enter a title in the primary language tab.');
            return;
        }
        if (Number(buyQty) < 1 || Number(getQty) < 1) {
            toast.error('Invalid quantities', 'Buy and Get quantities must be at least 1.');
            return;
        }
        if (!startDate || !endDate || endDate <= startDate) {
            toast.error('Invalid schedule', 'Select a valid start and end date/time.');
            return;
        }
        if (orderTypes.length === 0) {
            toast.error('Order type required', 'Select at least one order type (Delivery or Take Away).');
            return;
        }

        const fd = new FormData();
        fd.append('title', defaultTitle);
        fd.append('description', (descriptions[primaryCode] ?? '').trim());
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('title_translations[]', titles[loc.code] ?? (loc.code === primaryCode ? defaultTitle : ''));
            fd.append('description_translations[]', descriptions[loc.code] ?? '');
        });
        fd.append('buy_qty', buyQty);
        fd.append('get_qty', getQty);
        fd.append('start_date', startDate);
        fd.append('end_date', endDate);
        if (usageTotal) fd.append('usage_limit_total', usageTotal);
        if (usagePerCustomer) fd.append('usage_limit_per_customer', usagePerCustomer);
        orderTypes.forEach((ot) => fd.append('order_types[]', ot));
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/bogo-offer/update/${editingId}`, fd);
                toast.success('BOGO offer updated');
            } else {
                await axios.post('/admin/bogo-offer/store', fd);
                toast.success('BOGO offer created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save BOGO offer.'));
        } finally {
            setSaving(false);
        }
    };

    const openEnrollModal = (offer: BogoOfferRow) => {
        setEnrollOffer(offer);
        setBuyLines([{ item_id: filteredStoreItems[0]?.id ? String(filteredStoreItems[0].id) : '', quantity: offer.buy_qty }]);
        setGetLines([{ item_id: filteredStoreItems[0]?.id ? String(filteredStoreItems[0].id) : '', quantity: offer.get_qty }]);
        setBundlePrice('');
    };

    const refreshModalOffer = (pageProps: unknown, offerId: number) => {
        const list = unwrapRows((pageProps as BogoProps).offers);
        setEnrollOffer(list.find((o) => o.id === offerId) ?? null);
    };

    const handleEnrollStore = async (e: FormEvent) => {
        e.preventDefault();
        if (!enrollOffer || !enrollStoreId) {
            toast.error('Store required', 'Select a store to enroll.');
            return;
        }
        const buyTotal = buyLines.reduce((acc, l) => acc + (l.item_id ? Number(l.quantity) : 0), 0);
        const getTotal = getLines.reduce((acc, l) => acc + (l.item_id ? Number(l.quantity) : 0), 0);
        if (buyTotal !== enrollOffer.buy_qty || getTotal !== enrollOffer.get_qty) {
            toast.error(
                'Quantity mismatch',
                `Selected Buy items must total ${enrollOffer.buy_qty} (got ${buyTotal}) and Get items must total ${enrollOffer.get_qty} (got ${getTotal}).`,
            );
            return;
        }

        setEnrollBusy(true);
        try {
            await axios.post(`/admin/bogo-offer/add-store/${enrollOffer.id}`, {
                store_id: Number(enrollStoreId),
                bundle_price: bundlePrice ? Number(bundlePrice) : null,
                buy_items: buyLines
                    .filter((l) => l.item_id)
                    .map((l) => ({ item_id: Number(l.item_id), quantity: Number(l.quantity) })),
                get_items: getLines
                    .filter((l) => l.item_id)
                    .map((l) => ({ item_id: Number(l.item_id), quantity: Number(l.quantity) })),
            });
            toast.success('Store & BOGO items enrolled');
            router.reload({
                onSuccess: (page) => refreshModalOffer(page.props, enrollOffer.id),
            });
        } catch (err) {
            toast.error('Enrollment failed', extractAxiosError(err, 'Unable to enroll store in BOGO offer.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const handleEnrollmentStatus = async (offerId: number, enrollmentId: number, status: 'approved' | 'rejected') => {
        setEnrollBusy(true);
        try {
            await axios.post(`/admin/bogo-offer/confirmation/${offerId}/${enrollmentId}/${status}`);
            toast.success(`Enrollment ${status}`);
            router.reload({
                onSuccess: (page) => refreshModalOffer(page.props, offerId),
            });
        } catch (err) {
            toast.error('Action failed', extractAxiosError(err, 'Unable to update enrollment status.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const handleRemoveEnrollment = async (offerId: number, enrollmentId: number) => {
        setEnrollBusy(true);
        try {
            await axios.delete(`/admin/bogo-offer/remove-store/${offerId}/${enrollmentId}`);
            toast.success('Store removed from BOGO offer');
            router.reload({
                onSuccess: (page) => refreshModalOffer(page.props, offerId),
            });
        } catch (err) {
            toast.error('Remove failed', extractAxiosError(err, 'Unable to remove enrollment.'));
        } finally {
            setEnrollBusy(false);
        }
    };

    const columns: ColumnDef<BogoOfferRow>[] = [
        {
            id: 'title',
            header: 'BOGO Offer',
            accessor: (o) => (
                <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700 shrink-0">
                        <Gift className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="font-semibold text-slate-900">{o.title}</p>
                        <p className="text-xs font-medium text-teal-700">
                            Buy {o.buy_qty} · Get {o.get_qty} Free
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'window',
            header: 'Schedule & Limits',
            accessor: (o) => (
                <div className="text-xs tabular-nums">
                    <p className="text-slate-700">{formatDateTime(o.start_date)}</p>
                    <p className="text-slate-400">to {formatDateTime(o.end_date)}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                        Uses: {o.total_uses}
                        {o.usage_limit_total ? ` / ${o.usage_limit_total}` : ''} · Cap {o.usage_limit_per_customer ?? '∞'}/user
                    </p>
                </div>
            ),
        },
        {
            id: 'stores',
            header: 'Stores & Bundles',
            align: 'center',
            accessor: (o) => {
                const count = o.enrollments?.length ?? o.stores_count ?? 0;
                return (
                    <button
                        type="button"
                        onClick={() => openEnrollModal(o)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                    >
                        <Store className="h-3.5 w-3.5" />
                        {count} Store{count === 1 ? '' : 's'}
                    </button>
                );
            },
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (o) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(o.status)}
                        label={`Toggle BOGO ${o.title}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/bogo-offer/status/${o.id}`, { status: next ? 1 : 0 });
                            toast.success('BOGO status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={o.status ? 'approved' : 'denied'} label={o.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (o) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => openEnrollModal(o)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                    >
                        Configure Items
                    </button>
                    <button
                        type="button"
                        onClick={() => startEdit(o)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(o.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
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
                    title={editingId ? 'Edit BOGO Offer' : 'Create Buy-One-Get-One (BOGO) Offer'}
                    description="Define buy/get quantities, redemption limits, and schedule windows; stores configure their eligible buy/get items."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <div className="grid gap-4 md:grid-cols-2">
                                    <FormField name={`title_${loc.code}`} label={`Offer Title (${loc.label})`} required={loc.code === locales[0]?.code}>
                                        <input
                                            id={`title_${loc.code}`}
                                            type="text"
                                            value={titles[loc.code] ?? ''}
                                            onChange={(e) => setTitles((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="e.g. Buy 1 Get 1 Beverage"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`desc_${loc.code}`} label={`Description (${loc.label})`}>
                                        <input
                                            id={`desc_${loc.code}`}
                                            type="text"
                                            value={descriptions[loc.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="Terms & highlight copy"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="buy_qty" label="Buy Quantity" required>
                        <input
                            id="buy_qty"
                            type="number"
                            min="1"
                            required
                            value={buyQty}
                            onChange={(e) => setBuyQty(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="get_qty" label="Get Quantity (Free)" required>
                        <input
                            id="get_qty"
                            type="number"
                            min="1"
                            required
                            value={getQty}
                            onChange={(e) => setGetQty(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="usage_limit_per_customer" label="Limit Per Customer">
                        <input
                            id="usage_limit_per_customer"
                            type="number"
                            min="1"
                            value={usagePerCustomer}
                            onChange={(e) => setUsagePerCustomer(e.target.value)}
                            placeholder="Unlimited"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="start_date" label="Start Date & Time" required>
                        <input
                            id="start_date"
                            type="datetime-local"
                            required
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="end_date" label="End Date & Time" required>
                        <input
                            id="end_date"
                            type="datetime-local"
                            required
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                    </FormField>

                    <FormField name="usage_limit_total" label="Total Global Redemptions">
                        <input
                            id="usage_limit_total"
                            type="number"
                            min="1"
                            value={usageTotal}
                            onChange={(e) => setUsageTotal(e.target.value)}
                            placeholder="Unlimited"
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <div className="md:col-span-2">
                        <p className="mb-1.5 text-xs font-medium text-slate-700">Eligible Order Types *</p>
                        <div className="flex flex-wrap gap-3">
                            {[
                                { value: 'delivery', label: 'Delivery' },
                                { value: 'take_away', label: 'Take Away / Self-Pickup' },
                            ].map((opt) => (
                                <label key={opt.value} className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={orderTypes.includes(opt.value)}
                                        onChange={() => toggleOrderType(opt.value)}
                                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                    />
                                    {opt.label}
                                </label>
                            ))}
                        </div>
                    </div>

                    <FormField name="image" label="Offer Cover Image">
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
                        />
                    </FormField>
                </FormSection>

                <div className="flex justify-end gap-2">
                    {editingId && (
                        <button
                            type="button"
                            onClick={resetForm}
                            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700"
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
                        {saving ? 'Saving...' : editingId ? 'Update BOGO Offer' : 'Create BOGO Offer'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search BOGO offers...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val);
                    },
                }}
                toolbarSlot={
                    <a
                        href="/admin/bogo-offer/export"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                }
                pagination={
                    pagination
                        ? {
                              currentPage: pagination.current_page,
                              perPage: pagination.per_page,
                              total: pagination.total,
                              lastPage: pagination.last_page,
                              onPageChange: (p) => applySearch(search, p),
                          }
                        : undefined
                }
                emptyState={{
                    icon: <Gift className="h-8 w-8" />,
                    title: 'No BOGO offers yet',
                    description: 'Create Buy-X-Get-Y offers and configure participating store item bundles.',
                }}
            />

            {/* Store Enrollment & Buy/Get Configuration Modal */}
            {enrollOffer && (
                <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                            <div>
                                <h2 className="text-base font-semibold text-slate-900">
                                    BOGO Store Enrollment & Items — {enrollOffer.title}
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Required ratio: Buy <strong>{enrollOffer.buy_qty}</strong> · Get <strong>{enrollOffer.get_qty}</strong> free
                                </p>
                            </div>
                            <button type="button" onClick={() => setEnrollOffer(null)} className="text-slate-400 hover:text-slate-600">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <form onSubmit={handleEnrollStore} className="mt-4 space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                            <div className="grid gap-3 md:grid-cols-2">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-700">Store</label>
                                    <select
                                        value={enrollStoreId}
                                        onChange={(e) => setEnrollStoreId(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                                    >
                                        <option value="">Select store...</option>
                                        {stores.map((s) => (
                                            <option key={s.id} value={s.id}>
                                                {s.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-slate-700">Bundle Override Price (S$, optional)</label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        min="0"
                                        value={bundlePrice}
                                        onChange={(e) => setBundlePrice(e.target.value)}
                                        placeholder="Auto from buy items"
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums"
                                    />
                                </div>
                            </div>

                            <div className="grid gap-4 md:grid-cols-2">
                                {/* Buy Items */}
                                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-slate-800">
                                            Buy Items (Target Qty: {enrollOffer.buy_qty})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setBuyLines((p) => [...p, { item_id: '', quantity: 1 }])}
                                            className="text-xs font-semibold text-teal-700 hover:underline"
                                        >
                                            + Add Line
                                        </button>
                                    </div>
                                    {buyLines.map((line, idx) => (
                                        <div key={idx} className="flex items-center gap-2">
                                            <select
                                                value={line.item_id}
                                                onChange={(e) =>
                                                    setBuyLines((prev) =>
                                                        prev.map((x, i) => (i === idx ? { ...x, item_id: e.target.value } : x)),
                                                    )
                                                }
                                                className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                            >
                                                <option value="">Select buy item...</option>
                                                {filteredStoreItems.map((it) => (
                                                    <option key={it.id} value={it.id}>
                                                        {it.name} ({formatCurrency(it.price)})
                                                    </option>
                                                ))}
                                            </select>
                                            <input
                                                type="number"
                                                min="1"
                                                value={line.quantity}
                                                onChange={(e) =>
                                                    setBuyLines((prev) =>
                                                        prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)),
                                                    )
                                                }
                                                className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs tabular-nums"
                                            />
                                            {buyLines.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setBuyLines((prev) => prev.filter((_, i) => i !== idx))}
                                                    className="text-rose-600"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>

                                {/* Get Items */}
                                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-slate-800">
                                            Get Items (Target Qty: {enrollOffer.get_qty})
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setGetLines((p) => [...p, { item_id: '', quantity: 1 }])}
                                            className="text-xs font-semibold text-teal-700 hover:underline"
                                        >
                                            + Add Line
                                        </button>
                                    </div>
                                    {getLines.map((line, idx) => (
                                        <div key={idx} className="flex items-center gap-2">
                                            <select
                                                value={line.item_id}
                                                onChange={(e) =>
                                                    setGetLines((prev) =>
                                                        prev.map((x, i) => (i === idx ? { ...x, item_id: e.target.value } : x)),
                                                    )
                                                }
                                                className="flex-1 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                                            >
                                                <option value="">Select free item...</option>
                                                {filteredStoreItems.map((it) => (
                                                    <option key={it.id} value={it.id}>
                                                        {it.name} ({formatCurrency(it.price)})
                                                    </option>
                                                ))}
                                            </select>
                                            <input
                                                type="number"
                                                min="1"
                                                value={line.quantity}
                                                onChange={(e) =>
                                                    setGetLines((prev) =>
                                                        prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) } : x)),
                                                    )
                                                }
                                                className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-xs tabular-nums"
                                            />
                                            {getLines.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setGetLines((prev) => prev.filter((_, i) => i !== idx))}
                                                    className="text-rose-600"
                                                >
                                                    <X className="h-3.5 w-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={enrollBusy}
                                    className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    {enrollBusy ? 'Saving...' : 'Enroll Store & Save Items'}
                                </button>
                            </div>
                        </form>

                        <div className="mt-4 divide-y divide-slate-100 rounded-lg border border-slate-200">
                            {(enrollOffer.enrollments ?? []).length === 0 ? (
                                <p className="p-6 text-center text-xs text-slate-500">No stores enrolled yet.</p>
                            ) : (
                                (enrollOffer.enrollments ?? []).map((en) => (
                                    <div key={en.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                                        <div>
                                            <p className="font-semibold text-slate-900">
                                                {en.store?.name ?? `Store #${en.store_id}`}
                                                {en.bundle_price ? ` · ${formatCurrency(en.bundle_price)}` : ''}
                                            </p>
                                            {en.items && en.items.length > 0 && (
                                                <p className="mt-0.5 text-slate-500">
                                                    Buy:{' '}
                                                    {en.items
                                                        .filter((i) => i.type === 'buy')
                                                        .map((i) => `${i.quantity}x ${i.item_name ?? `#${i.item_id}`}`)
                                                        .join(', ')}{' '}
                                                    | Get:{' '}
                                                    {en.items
                                                        .filter((i) => i.type === 'get')
                                                        .map((i) => `${i.quantity}x ${i.item_name ?? `#${i.item_id}`}`)
                                                        .join(', ')}
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <StatusBadge status={en.status} />
                                            {en.status === 'pending' && (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={enrollBusy}
                                                        onClick={() => handleEnrollmentStatus(enrollOffer.id, en.id, 'approved')}
                                                        className="rounded bg-emerald-600 p-1 text-white hover:bg-emerald-700"
                                                        title="Approve"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={enrollBusy}
                                                        onClick={() => handleEnrollmentStatus(enrollOffer.id, en.id, 'rejected')}
                                                        className="rounded bg-rose-600 p-1 text-white hover:bg-rose-700"
                                                        title="Reject"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                    </button>
                                                </>
                                            )}
                                            <button
                                                type="button"
                                                disabled={enrollBusy}
                                                onClick={() => handleRemoveEnrollment(enrollOffer.id, en.id)}
                                                className="rounded border border-rose-200 p-1 text-rose-600 hover:bg-rose-50"
                                                title="Remove store"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete BOGO Offer"
                description="Delete this BOGO offer and all associated store bundle enrollments?"
                confirmLabel="Delete BOGO"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/bogo-offer/delete/${deleteId}`, {
                            onSuccess: () => toast.success('BOGO offer deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Bogo(props: BogoProps) {
    return (
        <AdminShell
            title="BOGO Offers"
            subtitle="Manage Buy-X-Get-Y promotions, store enrollments, and paired buy/get item bundles."
        >
            <Head title="BOGO Offers" />
            <BogoContent {...props} />
        </AdminShell>
    );
}
