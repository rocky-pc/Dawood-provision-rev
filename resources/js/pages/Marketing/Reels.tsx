import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Eye, Film, Heart, Pencil, Play, Plus, ShoppingBag, Store, Trash2, Video, X } from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { MultiLangTabs } from '@/components/ui/MultiLangTabs';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { LanguageOption, Paginated, SharedPageProps } from '@/types';

interface TranslationEntry {
    locale: string;
    key: string;
    value: string;
}

interface ReelRow {
    id: number;
    store_id: number;
    module_id?: number | null;
    productable_id?: number | null;
    product_id?: number | null;
    description: string;
    video?: string | null;
    video_full_url?: string | null;
    thumbnail?: string | null;
    thumbnail_full_url?: string | null;
    order_now_button?: boolean;
    is_always_visible?: boolean;
    start_date?: string | null;
    end_date?: string | null;
    status: boolean;
    total_views?: number;
    total_likes?: number;
    views_count?: number;
    likes_count?: number;
    total_store_visits?: number;
    order_count?: number;
    total_sale_amount?: number;
    reel_status_label?: string | null;
    store?: { id: number; name: string } | null;
    productable?: { id: number; name: string } | null;
    product?: { id: number; name: string } | null;
    translations?: TranslationEntry[];
}

interface ReelsOverview {
    total_reels?: number;
    total_views?: number;
    total_likes?: number;
    total_store_visits?: number;
    total_sale?: number;
    total_sale_amount?: number;
}

interface ReelsProps {
    reels: Paginated<ReelRow> | ReelRow[];
    stores?: Array<{ id: number; name: string; zone_id?: number; module_id?: number }>;
    items?: Array<{ id: number; name: string; store_id?: number; module_id?: number; price?: number }>;
    products?: Array<{ id: number; name: string; store_id?: number; module_id?: number; price?: number }>;
    overview?: ReelsOverview;
    filters?: {
        search?: string;
        store_id?: string | number | null;
        status?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string; errors?: Record<string, string[] | string> } | undefined;
        if (data?.errors) {
            const first = Object.keys(data.errors)[0];
            const entry = first ? data.errors[first] : undefined;
            if (Array.isArray(entry) && entry[0]) return entry[0];
            if (typeof entry === 'string') return entry;
        }
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function formatCompactCount(val: number | undefined | null): string {
    const n = Number(val ?? 0);
    if (!Number.isFinite(n)) return '0';
    return n.toLocaleString('en-SG');
}

function formatSlashDate(isoDate: string): string {
    const parts = isoDate.slice(0, 10).split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[1]}/${parts[2]}/${parts[0]}`;
}

function ReelsContent({ reels, stores = [], items = [], products = [], overview, filters }: ReelsProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(reels);
    const pagination = !Array.isArray(reels) ? reels : null;
    const productOptions = items.length > 0 ? items : products;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [previewReel, setPreviewReel] = useState<ReelRow | null>(null);
    const [saving, setSaving] = useState(false);

    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [storeId, setStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [productId, setProductId] = useState<string>('');
    const [orderNowButton, setOrderNowButton] = useState(true);
    const [isAlwaysVisible, setIsAlwaysVisible] = useState(true);
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [videoFile, setVideoFile] = useState<File | null>(null);
    const [thumbnailFile, setThumbnailFile] = useState<File | null>(null);
    const [existingThumbUrl, setExistingThumbUrl] = useState<string | null>(null);

    const filteredProducts = useMemo(() => {
        if (!storeId) return productOptions;
        const matched = productOptions.filter((p) => !p.store_id || String(p.store_id) === storeId);
        return matched.length > 0 ? matched : productOptions;
    }, [productOptions, storeId]);

    const thumbPreviewUrl = useMemo(() => {
        if (thumbnailFile) return URL.createObjectURL(thumbnailFile);
        return existingThumbUrl;
    }, [thumbnailFile, existingThumbUrl]);

    useEffect(() => {
        if (!thumbnailFile || !thumbPreviewUrl) return;
        return () => {
            URL.revokeObjectURL(thumbPreviewUrl);
        };
    }, [thumbnailFile, thumbPreviewUrl]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && previewReel) {
                setPreviewReel(null);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [previewReel]);

    const stats = useMemo(() => {
        const totalReels = overview?.total_reels ?? pagination?.total ?? rows.length;
        const totalViews =
            overview?.total_views ?? rows.reduce((sum, r) => sum + Number(r.total_views ?? r.views_count ?? 0), 0);
        const totalLikes =
            overview?.total_likes ?? rows.reduce((sum, r) => sum + Number(r.total_likes ?? r.likes_count ?? 0), 0);
        const totalVisits =
            overview?.total_store_visits ?? rows.reduce((sum, r) => sum + Number(r.total_store_visits ?? 0), 0);
        const totalOrders =
            overview?.total_sale ?? rows.reduce((sum, r) => sum + Number(r.order_count ?? 0), 0);
        const totalSaleAmount =
            overview?.total_sale_amount ?? rows.reduce((sum, r) => sum + Number(r.total_sale_amount ?? 0), 0);

        return { totalReels, totalViews, totalLikes, totalVisits, totalOrders, totalSaleAmount };
    }, [overview, pagination, rows]);

    const applyFilters = (next: { search?: string; store_id?: string; page?: number }) => {
        const nextStore = next.store_id ?? storeFilter;
        router.get(
            '/admin/reels',
            {
                search: (next.search ?? search) || undefined,
                store_id: nextStore || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const resetForm = () => {
        setEditingId(null);
        setDescriptions({});
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setProductId('');
        setOrderNowButton(true);
        setIsAlwaysVisible(true);
        setStartDate('');
        setEndDate('');
        setVideoFile(null);
        setThumbnailFile(null);
        setExistingThumbUrl(null);
    };

    const startEdit = (row: ReelRow) => {
        setEditingId(row.id);
        const map: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                map[loc.code] = row.description ?? '';
            } else {
                map[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setDescriptions(map);
        setStoreId(row.store_id ? String(row.store_id) : '');
        const linkedId = row.productable_id ?? row.product_id ?? row.productable?.id ?? row.product?.id ?? null;
        setProductId(linkedId ? String(linkedId) : '');
        setOrderNowButton(row.order_now_button ?? true);
        setIsAlwaysVisible(row.is_always_visible ?? true);
        setStartDate(row.start_date ? row.start_date.slice(0, 10) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 10) : '');
        setVideoFile(null);
        setThumbnailFile(null);
        setExistingThumbUrl(row.thumbnail_full_url ?? null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultDescription = (descriptions[primaryCode] ?? '').trim();

        if (!storeId) {
            toast.error('Store required', 'Select the store publishing this shoppable reel.');
            return;
        }
        if (!defaultDescription) {
            toast.error('Caption required', 'Enter a reel caption or product pitch.');
            return;
        }
        if (!isAlwaysVisible && (!startDate || !endDate || endDate < startDate)) {
            toast.error('Invalid visibility dates', 'Provide valid start and end dates.');
            return;
        }
        if (!editingId && !videoFile) {
            toast.error('Video required', 'Upload a vertical or short-form reel video.');
            return;
        }
        if (!editingId && !thumbnailFile) {
            toast.error('Thumbnail required', 'Upload a cover thumbnail image for the reel.');
            return;
        }

        const fd = new FormData();
        fd.append('store_id', storeId);
        if (productId) {
            fd.append('product_id', productId);
        }
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('description[]', descriptions[loc.code] ?? (loc.code === primaryCode ? defaultDescription : ''));
        });
        fd.append('order_now_button', orderNowButton ? '1' : '0');
        fd.append('is_always_visible', isAlwaysVisible ? '1' : '0');
        if (!isAlwaysVisible && startDate && endDate) {
            fd.append('start_date', startDate);
            fd.append('end_date', endDate);
            fd.append('dates', `${formatSlashDate(startDate)} - ${formatSlashDate(endDate)}`);
        }
        if (videoFile) fd.append('video', videoFile);
        if (thumbnailFile) fd.append('thumbnail', thumbnailFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/reels/update/${editingId}`, fd);
                toast.success('Reel updated');
            } else {
                await axios.post('/admin/reels/store', fd);
                toast.success('Shoppable reel published');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save reel.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<ReelRow>[] = [
        {
            id: 'reel',
            header: 'Reel',
            accessor: (r) => {
                const linkedProduct = r.productable?.name ?? r.product?.name;
                return (
                    <div className="flex items-start gap-3 max-w-md">
                        <button
                            type="button"
                            onClick={() => setPreviewReel(r)}
                            aria-label={`Preview reel ${r.id}`}
                            className="group relative h-16 w-12 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-900"
                        >
                            {r.thumbnail_full_url ? (
                                <img
                                    src={r.thumbnail_full_url}
                                    alt={r.description}
                                    className="h-full w-full object-cover transition group-hover:scale-105"
                                />
                            ) : (
                                <div className="flex h-full w-full items-center justify-center text-slate-400">
                                    <Film className="h-5 w-5" />
                                </div>
                            )}
                            <span className="absolute inset-0 flex items-center justify-center bg-slate-950/35 text-white opacity-90 group-hover:bg-slate-950/50">
                                <Play className="h-4 w-4 fill-white" />
                            </span>
                        </button>
                        <div className="min-w-0">
                            <p className="font-semibold text-slate-900 line-clamp-2">{r.description}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                                    <Store className="h-3 w-3 text-teal-700" />
                                    {r.store?.name ?? `Store #${r.store_id}`}
                                </span>
                                {linkedProduct && (
                                    <span className="inline-flex items-center gap-1 rounded-md bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">
                                        <ShoppingBag className="h-3 w-3" />
                                        {linkedProduct}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                );
            },
        },
        {
            id: 'schedule',
            header: 'Visibility & CTA',
            accessor: (r) => (
                <div className="space-y-1 text-xs">
                    <p className="text-slate-600 tabular-nums">
                        {r.is_always_visible
                            ? 'Always Visible'
                            : r.start_date && r.end_date
                              ? `${r.start_date.slice(0, 10)} → ${r.end_date.slice(0, 10)}`
                              : 'Scheduled'}
                    </p>
                    {r.order_now_button && (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                            Order Now CTA
                        </span>
                    )}
                </div>
            ),
        },
        {
            id: 'engagement',
            header: 'Engagement',
            accessor: (r) => {
                const views = Number(r.total_views ?? r.views_count ?? 0);
                const likes = Number(r.total_likes ?? r.likes_count ?? 0);
                const visits = Number(r.total_store_visits ?? 0);
                const orders = Number(r.order_count ?? 0);
                return (
                    <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums text-slate-600">
                        <span className="inline-flex items-center gap-1" title="Views">
                            <Eye className="h-3.5 w-3.5 text-sky-600" />
                            <strong className="font-semibold text-slate-900">{formatCompactCount(views)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1" title="Likes">
                            <Heart className="h-3.5 w-3.5 text-rose-500" />
                            <strong className="font-semibold text-slate-900">{formatCompactCount(likes)}</strong>
                        </span>
                        <span className="inline-flex items-center gap-1" title="Store Visits">
                            <Store className="h-3.5 w-3.5 text-teal-600" />
                            {formatCompactCount(visits)}
                        </span>
                        {orders > 0 && (
                            <span className="inline-flex items-center gap-1 text-emerald-700" title="Orders from Reel">
                                <ShoppingBag className="h-3.5 w-3.5" />
                                {formatCompactCount(orders)}
                            </span>
                        )}
                    </div>
                );
            },
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (r) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(r.status)}
                        label={`Toggle reel ${r.id}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/reels/status/${r.id}`, { status: next ? 1 : 0 });
                            toast.success('Reel status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge
                        status={r.status ? 'approved' : 'denied'}
                        label={r.reel_status_label ? r.reel_status_label : r.status ? 'Active' : 'Inactive'}
                    />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(r)}
                        aria-label={`Edit reel ${r.id}`}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(r.id)}
                        aria-label={`Delete reel ${r.id}`}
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
            {/* Engagement Overview Strip */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">Total Reels</span>
                        <Film className="h-4 w-4 text-violet-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{formatCompactCount(stats.totalReels)}</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">Total Views</span>
                        <Eye className="h-4 w-4 text-sky-600" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{formatCompactCount(stats.totalViews)}</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">Total Likes</span>
                        <Heart className="h-4 w-4 text-rose-500" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{formatCompactCount(stats.totalLikes)}</p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-500">Reel Orders &amp; Sales</span>
                        <ShoppingBag className="h-4 w-4 text-teal-700" />
                    </div>
                    <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
                        {formatCompactCount(stats.totalOrders)}{' '}
                        <span className="text-sm font-medium text-slate-500">({formatCurrency(stats.totalSaleAmount)})</span>
                    </p>
                </div>
            </div>

            {/* Create / Edit Shoppable Reel Form */}
            <form onSubmit={submit} className="space-y-4">
                <FormSection
                    title={editingId ? 'Edit Shoppable Reel' : 'Upload Shoppable Video Reel'}
                    description="Publish short-form shoppable reels linked to Singapore stores and featured products."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <FormField
                                    name={`description_${loc.code}`}
                                    label={`Reel Caption (${loc.label})`}
                                    required={loc.code === locales[0]?.code}
                                    hint={`${(descriptions[loc.code] ?? '').length}/200 characters`}
                                >
                                    <textarea
                                        id={`description_${loc.code}`}
                                        rows={2}
                                        maxLength={200}
                                        value={descriptions[loc.code] ?? ''}
                                        onChange={(e) => setDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                        placeholder="e.g. Freshly harvested organic greens delivered across Singapore in 45 mins!"
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                    />
                                </FormField>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="store_id" label="Store Picker" required>
                        <select
                            id="store_id"
                            value={storeId}
                            onChange={(e) => {
                                setStoreId(e.target.value);
                                setProductId('');
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        >
                            <option value="">Select store...</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="product_id" label="Linked Product (Shoppable Tag)" hint="Optional product highlighted with Order Now CTA">
                        <select
                            id="product_id"
                            value={productId}
                            onChange={(e) => setProductId(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                        >
                            <option value="">No specific product (Store reel)</option>
                            {filteredProducts.map((p) => (
                                <option key={p.id} value={p.id}>
                                    {p.name}
                                    {p.price !== undefined ? ` (${formatCurrency(p.price)})` : ''}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <div className="flex flex-col justify-center gap-2.5 pt-2">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={orderNowButton}
                                onChange={(e) => setOrderNowButton(e.target.checked)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Show &ldquo;Order Now&rdquo; Shoppable CTA
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={isAlwaysVisible}
                                onChange={(e) => setIsAlwaysVisible(e.target.checked)}
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                            />
                            Always Visible (No Expiry Window)
                        </label>
                    </div>

                    {!isAlwaysVisible && (
                        <>
                            <FormField name="start_date" label="Visibility Start Date" required>
                                <input
                                    id="start_date"
                                    type="date"
                                    required
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <FormField name="end_date" label="Visibility End Date" required>
                                <input
                                    id="end_date"
                                    type="date"
                                    required
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                />
                            </FormField>
                            <div className="hidden md:block" />
                        </>
                    )}

                    <FormField
                        name="video"
                        label="Reel Video (MP4 / WebM)"
                        required={!editingId}
                        hint={videoFile ? `Selected: ${videoFile.name}` : 'Vertical 9:16 short video recommended'}
                    >
                        <div className="flex items-center gap-2">
                            <input
                                id="video"
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime"
                                onChange={(e) => setVideoFile(e.target.files?.[0] ?? null)}
                                className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold hover:file:bg-slate-200"
                            />
                        </div>
                    </FormField>

                    <FormField name="thumbnail" label="Cover Thumbnail (9:16)" required={!editingId} className="md:col-span-2">
                        <div className="flex flex-wrap items-center gap-3">
                            <input
                                id="thumbnail"
                                type="file"
                                accept="image/*"
                                onChange={(e) => setThumbnailFile(e.target.files?.[0] ?? null)}
                                className="block flex-1 min-w-[200px] text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold hover:file:bg-slate-200"
                            />
                            {thumbPreviewUrl && (
                                <img
                                    src={thumbPreviewUrl}
                                    alt="Reel thumbnail preview"
                                    className="h-14 w-10 rounded-lg border border-slate-200 object-cover shrink-0"
                                />
                            )}
                        </div>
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
                        {saving ? 'Saving...' : editingId ? 'Update Reel' : 'Publish Reel'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search reels by caption or store...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val });
                    },
                }}
                toolbarSlot={
                    <select
                        aria-label="Filter by store"
                        value={storeFilter}
                        onChange={(e) => {
                            setStoreFilter(e.target.value);
                            applyFilters({ store_id: e.target.value });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="">All Stores</option>
                        {stores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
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
                    icon: <Video className="h-8 w-8" />,
                    title: 'No shoppable reels published',
                    description: 'Upload short-form product videos linked to stores and catalog items.',
                }}
            />

            {previewReel && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="reel-preview-title"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
                >
                    <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl">
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                                <h2 id="reel-preview-title" className="text-sm font-semibold text-slate-900">
                                    {previewReel.store?.name ?? `Store #${previewReel.store_id}`}
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{previewReel.description}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewReel(null)}
                                aria-label="Close preview"
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="mt-4 overflow-hidden rounded-xl bg-slate-950 flex items-center justify-center aspect-[9/16] max-h-[420px] mx-auto">
                            {previewReel.video_full_url ? (
                                <video
                                    src={previewReel.video_full_url}
                                    poster={previewReel.thumbnail_full_url ?? undefined}
                                    controls
                                    playsInline
                                    className="h-full w-full object-contain"
                                />
                            ) : previewReel.thumbnail_full_url ? (
                                <img
                                    src={previewReel.thumbnail_full_url}
                                    alt={previewReel.description}
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <div className="text-center text-xs text-slate-400 p-6">
                                    <Film className="mx-auto h-8 w-8 mb-2" />
                                    Video preview unavailable
                                </div>
                            )}
                        </div>

                        <div className="mt-4 flex items-center justify-between text-xs text-slate-600 border-t border-slate-100 pt-3">
                            <div className="flex items-center gap-3 tabular-nums">
                                <span className="inline-flex items-center gap-1">
                                    <Eye className="h-3.5 w-3.5 text-sky-600" />
                                    {formatCompactCount(previewReel.total_views ?? previewReel.views_count ?? 0)} views
                                </span>
                                <span className="inline-flex items-center gap-1">
                                    <Heart className="h-3.5 w-3.5 text-rose-500" />
                                    {formatCompactCount(previewReel.total_likes ?? previewReel.likes_count ?? 0)} likes
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => setPreviewReel(null)}
                                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Shoppable Reel"
                description="Remove this video reel and its engagement metrics from the storefront?"
                confirmLabel="Delete Reel"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/reels/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Reel deleted'),
                            onError: () => toast.error('Delete failed', 'Unable to delete reel.'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Reels(props: ReelsProps) {
    return (
        <AdminShell
            title="Shoppable Video Reels"
            subtitle="Manage store video reels, linked catalog products, engagement analytics, and storefront visibility."
        >
            <Head title="Reels" />
            <ReelsContent {...props} />
        </AdminShell>
    );
}
