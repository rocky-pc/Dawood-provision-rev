import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    CheckCircle2,
    Globe,
    Layers,
    Package,
    Pencil,
    Star,
    Store as StoreIcon,
    Tag,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';

interface ReviewRow {
    id: number;
    rating: number;
    comment?: string | null;
    status: boolean;
    created_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null } | null;
}

interface ItemDetail {
    id: number;
    name: string;
    description?: string | null;
    image_full_url?: string | null;
    images_full_url?: string[];
    price: number;
    discount: number;
    discount_type: string;
    stock: number;
    status: boolean;
    is_new?: boolean;
    veg?: boolean;
    is_halal?: boolean;
    organic?: boolean;
    order_count?: number;
    avg_rating?: number;
    rating_count?: number;
    variations?: Array<{ type: string; price: number; stock?: number }> | string | null;
    food_variations?: Array<{ name: string; type: string; values?: Array<{ label: string; optionPrice: number }> }> | string | null;
    store?: { id: number; name: string; zone?: { id: number; name: string } | null } | null;
    category?: { id: number; name: string; parent?: { id: number; name: string } | null } | null;
    unit?: { id: number; unit: string } | null;
    tags?: Array<{ id?: number; tag: string }>;
    nutritions?: Array<{ id?: number; nutrition: string }>;
    allergies?: Array<{ id?: number; allergy: string }>;
    seo_data?: { title?: string | null; description?: string | null; image_full_url?: string | null } | null;
    meta_title?: string | null;
    meta_description?: string | null;
}

interface ShowProps {
    item: ItemDetail;
    reviews?: { data?: ReviewRow[] } | ReviewRow[];
    pendingRequest?: { id: number } | null;
    pendingRequestId?: number | null;
    seoData?: { title?: string | null; description?: string | null; image_full_url?: string | null } | null;
}

function parseArray<T>(raw: T[] | string | null | undefined): T[] {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw;
    try {
        const d = JSON.parse(raw);
        return Array.isArray(d) ? (d as T[]) : [];
    } catch {
        return [];
    }
}

function ShowContent({ item, reviews: rawReviews = [], pendingRequest, pendingRequestId: rawPendingId, seoData }: ShowProps) {
    const toast = useToast();
    const [deleteOpen, setDeleteOpen] = useState(false);

    const reviews: ReviewRow[] = Array.isArray(rawReviews) ? rawReviews : rawReviews?.data ?? [];
    const pendingRequestId = rawPendingId ?? pendingRequest?.id ?? null;

    const matrixVars = parseArray<{ type: string; price: number; stock?: number }>(item.variations);
    const foodVars = parseArray<{ name: string; type: string; values?: Array<{ label: string; optionPrice: number }> }>(
        item.food_variations,
    );
    const discountAmt =
        item.discount_type === 'percent' ? (Number(item.price) * Number(item.discount)) / 100 : Number(item.discount);
    const finalPrice = Math.max(Number(item.price) - discountAmt, 0);

    return (
        <div className="space-y-5">
            {pendingRequestId && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-medium text-amber-900">
                        This item has a pending merchant edit awaiting approval.
                    </span>
                    <Link
                        href={`/admin/item/requested/item/view/${pendingRequestId}`}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
                    >
                        Review Pending Diff
                    </Link>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Left 2 Columns */}
                <div className="lg:col-span-2 space-y-5">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col sm:flex-row gap-5">
                        <div className="shrink-0 space-y-2">
                            {item.image_full_url ? (
                                <img
                                    src={item.image_full_url}
                                    alt={item.name}
                                    className="h-36 w-36 rounded-xl object-cover border border-slate-200"
                                />
                            ) : (
                                <div className="flex h-36 w-36 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
                                    <Package className="h-10 w-10" />
                                </div>
                            )}
                            {item.images_full_url && item.images_full_url.length > 0 && (
                                <div className="flex gap-1.5">
                                    {item.images_full_url.slice(0, 4).map((url, idx) => (
                                        <img
                                            key={idx}
                                            src={url}
                                            alt=""
                                            className="h-8 w-8 rounded border border-slate-200 object-cover"
                                        />
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                                <div>
                                    <h2 className="text-lg font-bold text-slate-900">{item.name}</h2>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        {item.category?.parent ? `${item.category.parent.name} › ` : ''}
                                        {item.category?.name ?? 'Uncategorized'}
                                        {item.unit?.unit ? ` · Unit: ${item.unit.unit}` : ''}
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    <StatusBadge status={item.status ? 'online' : 'offline'} label={item.status ? 'Active' : 'Hidden'} />
                                    {item.is_new && (
                                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                                            New
                                        </span>
                                    )}
                                </div>
                            </div>

                            <div className="flex items-baseline gap-2.5">
                                <span className="text-xl font-bold text-teal-800 tabular-nums">{formatCurrency(finalPrice)}</span>
                                {discountAmt > 0 && (
                                    <span className="text-sm text-slate-400 line-through tabular-nums">
                                        {formatCurrency(item.price)}
                                    </span>
                                )}
                            </div>

                            {item.description && <p className="text-sm text-slate-600 leading-relaxed">{item.description}</p>}

                            <div className="flex flex-wrap gap-2 pt-1 text-xs">
                                {item.veg && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-800 font-medium">
                                        <CheckCircle2 className="h-3 w-3" /> Veg
                                    </span>
                                )}
                                {item.is_halal && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-800 font-medium">
                                        <CheckCircle2 className="h-3 w-3" /> Halal
                                    </span>
                                )}
                                {item.organic && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 text-teal-800 font-medium">
                                        Organic
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Variations / Option Groups */}
                    {(matrixVars.length > 0 || foodVars.length > 0) && (
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <Layers className="h-4 w-4 text-teal-700" />
                                Variations & Pricing
                            </h3>
                            {matrixVars.length > 0 && (
                                <div className="overflow-x-auto">
                                    <table className="min-w-full divide-y divide-slate-200 text-xs">
                                        <thead className="bg-slate-50">
                                            <tr>
                                                <th className="px-3 py-2 text-left font-semibold text-slate-600">Variant</th>
                                                <th className="px-3 py-2 text-right font-semibold text-slate-600">Price</th>
                                                <th className="px-3 py-2 text-right font-semibold text-slate-600">Stock</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {matrixVars.map((v) => (
                                                <tr key={v.type}>
                                                    <td className="px-3 py-2 font-medium text-slate-800">{v.type}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(v.price)}</td>
                                                    <td className="px-3 py-2 text-right tabular-nums">{v.stock ?? '—'}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                            {foodVars.length > 0 && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {foodVars.map((fg) => (
                                        <div key={fg.name} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                                            <div className="flex items-center justify-between font-semibold text-slate-800">
                                                <span>{fg.name}</span>
                                                <span className="capitalize text-slate-500">{fg.type}</span>
                                            </div>
                                            {(fg.values ?? []).map((val) => (
                                                <div key={val.label} className="flex justify-between text-slate-600">
                                                    <span>{val.label}</span>
                                                    <span className="tabular-nums">+{formatCurrency(val.optionPrice)}</span>
                                                </div>
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Nutrition / Allergies / Tags */}
                    {((item.nutritions?.length ?? 0) > 0 || (item.allergies?.length ?? 0) > 0 || (item.tags?.length ?? 0) > 0) && (
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            <div>
                                <p className="font-semibold text-slate-800 mb-2">Nutritions</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {(item.nutritions ?? []).map((n, i) => (
                                        <span key={i} className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-emerald-800">
                                            {n.nutrition}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <p className="font-semibold text-slate-800 mb-2">Allergens</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {(item.allergies ?? []).map((a, i) => (
                                        <span key={i} className="rounded-full bg-amber-50 px-2.5 py-0.5 text-amber-800">
                                            {a.allergy}
                                        </span>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <p className="font-semibold text-slate-800 mb-2">Search Tags</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {(item.tags ?? []).map((t, i) => (
                                        <span key={i} className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-slate-700">
                                            <Tag className="h-2.5 w-2.5" />
                                            {t.tag}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Reviews */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900">Customer Reviews ({reviews.length})</h3>
                        {reviews.length === 0 ? (
                            <p className="text-xs text-slate-500">No reviews submitted for this item yet.</p>
                        ) : (
                            <div className="divide-y divide-slate-100">
                                {reviews.map((rev) => (
                                    <div key={rev.id} className="py-3 flex items-start justify-between gap-4">
                                        <div className="space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-semibold text-slate-900">
                                                    {rev.customer ? `${rev.customer.f_name ?? ''} ${rev.customer.l_name ?? ''}`.trim() : 'Customer'}
                                                </span>
                                                <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-amber-600">
                                                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                                                    {rev.rating}
                                                </span>
                                                <span className="text-[11px] text-slate-400">{formatDateTime(rev.created_at)}</span>
                                            </div>
                                            {rev.comment && <p className="text-xs text-slate-600">{rev.comment}</p>}
                                        </div>
                                        <StatusToggle
                                            checked={Boolean(rev.status)}
                                            label={`Toggle review ${rev.id}`}
                                            onToggle={async (next) => {
                                                await axios.post(`/admin/item/reviews/status/${rev.id}`, { status: next ? 1 : 0 });
                                                toast.success('Review visibility updated');
                                                router.reload();
                                            }}
                                        />
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Sidebar */}
                <div className="space-y-5">
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
                        <h3 className="text-sm font-semibold text-slate-900">Stock & Performance</h3>
                        <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500">Current Stock</span>
                            <span className="font-semibold tabular-nums text-slate-900">{item.stock ?? 0}</span>
                        </div>
                        <div className="flex justify-between py-1.5 border-b border-slate-100">
                            <span className="text-slate-500">Total Orders</span>
                            <span className="font-semibold tabular-nums text-slate-900">{item.order_count ?? 0}</span>
                        </div>
                        <div className="flex justify-between py-1.5">
                            <span className="text-slate-500">Average Rating</span>
                            <span className="font-semibold tabular-nums text-slate-900">
                                {Number(item.avg_rating ?? 0).toFixed(1)} ({item.rating_count ?? reviews.length})
                            </span>
                        </div>
                    </div>

                    {item.store && (
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2 text-xs">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                                <StoreIcon className="h-4 w-4 text-teal-700" />
                                Store Information
                            </h3>
                            <Link href={`/admin/store/view/${item.store.id}`} className="block font-semibold text-teal-700 hover:underline">
                                {item.store.name}
                            </Link>
                            {item.store.zone && <p className="text-slate-500">Zone: {item.store.zone.name}</p>}
                        </div>
                    )}

                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-2 text-xs">
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                            <Globe className="h-4 w-4 text-teal-700" />
                            SEO Metadata
                        </h3>
                        <p className="font-semibold text-slate-800">
                            {seoData?.title ?? item.seo_data?.title ?? item.meta_title ?? item.name}
                        </p>
                        <p className="text-slate-500">
                            {seoData?.description ?? item.seo_data?.description ?? item.meta_description ?? 'No custom SEO description configured.'}
                        </p>
                    </div>
                </div>
            </div>

            <ConfirmModal
                open={deleteOpen}
                onOpenChange={setDeleteOpen}
                title="Delete Item"
                description={`Delete "${item.name}" permanently from the catalog?`}
                confirmLabel="Delete Item"
                onConfirm={async () => {
                    await axios.delete(`/admin/item/delete/${item.id}`);
                    toast.success('Item deleted');
                    router.visit('/admin/item/list');
                }}
            />
        </div>
    );
}

export default function Show(props: ShowProps) {
    return (
        <AdminShell
            title={props.item.name}
            subtitle={`Catalog Item #${props.item.id}`}
            actions={
                <div className="flex items-center gap-2">
                    <Link
                        href="/admin/item/list"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Back
                    </Link>
                    <Link
                        href={`/admin/item/edit/${props.item.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit Item
                    </Link>
                </div>
            }
        >
            <Head title={props.item.name} />
            <ShowContent {...props} />
        </AdminShell>
    );
}
