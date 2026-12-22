import { Head, Link, router } from '@inertiajs/react';
import { Copy, Eye, LayoutGrid, Package, Search, X } from 'lucide-react';
import { useState } from 'react';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface GalleryItem {
    id: number;
    name: string;
    description?: string | null;
    image_full_url?: string | null;
    price: number;
    veg?: boolean;
    store?: { id: number; name: string } | null;
    category?: { id: number; name: string } | null;
    unit?: { id: number; unit: string } | null;
    variations?: Array<{ type: string; price: number }> | string | null;
}

interface GalleryProps {
    items: Paginated<GalleryItem> | GalleryItem[];
    stores?: Array<{ id: number; name: string }>;
    categories?: Array<{ id: number; name: string }>;
    filters?: {
        search?: string;
        store_id?: string | number | null;
        category_id?: string | number | null;
        type?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function GalleryContent({ items, stores = [], categories = [], filters }: GalleryProps) {
    const rows = unwrapRows(items);
    const pagination = !Array.isArray(items) ? items : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : 'all');
    const [catFilter, setCatFilter] = useState(filters?.category_id ? String(filters.category_id) : 'all');
    const [inspectTarget, setInspectTarget] = useState<GalleryItem | null>(null);

    const applyFilters = (next: { search?: string; store_id?: string; category_id?: string; page?: number }) => {
        router.get(
            '/admin/item/product-gallery',
            {
                search: (next.search ?? search) || undefined,
                store_id: (next.store_id ?? storeFilter) !== 'all' ? next.store_id ?? storeFilter : undefined,
                category_id: (next.category_id ?? catFilter) !== 'all' ? next.category_id ?? catFilter : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    return (
        <div className="space-y-5">
            {/* Filter Toolbar */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => {
                            setSearch(e.target.value);
                            applyFilters({ search: e.target.value, page: 1 });
                        }}
                        placeholder="Search shared catalog items..."
                        className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-1.5 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                    />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={storeFilter}
                        onChange={(e) => {
                            setStoreFilter(e.target.value);
                            applyFilters({ store_id: e.target.value, page: 1 });
                        }}
                        aria-label="Filter gallery by store"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="all">All Stores</option>
                        {stores.map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.name}
                            </option>
                        ))}
                    </select>
                    <select
                        value={catFilter}
                        onChange={(e) => {
                            setCatFilter(e.target.value);
                            applyFilters({ category_id: e.target.value, page: 1 });
                        }}
                        aria-label="Filter gallery by category"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                        <option value="all">All Categories</option>
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {rows.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white py-14 text-center">
                    <LayoutGrid className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                    <p className="text-sm font-semibold text-slate-800">No gallery items found</p>
                    <p className="text-xs text-slate-500 mt-1">Try widening your store or category filters.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                    {rows.map((item) => (
                        <div
                            key={item.id}
                            className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs flex flex-col justify-between hover:border-teal-300 transition-colors"
                        >
                            <div>
                                <div className="aspect-[4/3] bg-slate-100 relative overflow-hidden">
                                    {item.image_full_url ? (
                                        <img
                                            src={item.image_full_url}
                                            alt={item.name}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <div className="h-full w-full flex items-center justify-center text-slate-400">
                                            <Package className="h-10 w-10" />
                                        </div>
                                    )}
                                    {item.category && (
                                        <span className="absolute top-2 left-2 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-slate-800 shadow-xs">
                                            {item.category.name}
                                        </span>
                                    )}
                                </div>
                                <div className="p-4 space-y-1">
                                    <h3 className="text-sm font-semibold text-slate-900 line-clamp-1">{item.name}</h3>
                                    <p className="text-xs text-slate-500 line-clamp-1">
                                        {item.store?.name ?? 'Master Catalog'}
                                        {item.unit?.unit ? ` · ${item.unit.unit}` : ''}
                                    </p>
                                    <p className="text-sm font-bold text-teal-800 tabular-nums pt-1">
                                        {formatCurrency(item.price)}
                                    </p>
                                </div>
                            </div>

                            <div className="border-t border-slate-100 px-4 py-2.5 bg-slate-50/50 flex items-center justify-between gap-2">
                                <button
                                    type="button"
                                    onClick={() => setInspectTarget(item)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                                >
                                    <Eye className="h-3.5 w-3.5" />
                                    Inspect
                                </button>
                                <Link
                                    href={`/admin/item/add-new?gallery_item_id=${item.id}`}
                                    className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800"
                                >
                                    <Copy className="h-3.5 w-3.5" />
                                    Quick Clone
                                </Link>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {pagination && pagination.last_page > 1 && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
                    <span>
                        Page <strong>{pagination.current_page}</strong> of <strong>{pagination.last_page}</strong>
                    </span>
                    <div className="flex gap-2">
                        <button
                            type="button"
                            disabled={pagination.current_page <= 1}
                            onClick={() => applyFilters({ page: pagination.current_page - 1 })}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-40"
                        >
                            Prev
                        </button>
                        <button
                            type="button"
                            disabled={pagination.current_page >= pagination.last_page}
                            onClick={() => applyFilters({ page: pagination.current_page + 1 })}
                            className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium disabled:opacity-40"
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}

            {/* Quick Inspect Modal */}
            {inspectTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4"
                >
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl space-y-4">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-base font-bold text-slate-900">{inspectTarget.name}</h3>
                                <p className="text-xs text-slate-500">
                                    {inspectTarget.category?.name ?? 'Uncategorized'} · {inspectTarget.store?.name ?? 'Catalog'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectTarget(null)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {inspectTarget.image_full_url && (
                            <img
                                src={inspectTarget.image_full_url}
                                alt={inspectTarget.name}
                                className="w-full h-48 rounded-lg object-cover border border-slate-200"
                            />
                        )}

                        <p className="text-xs text-slate-600 leading-relaxed">
                            {inspectTarget.description || 'No description provided.'}
                        </p>

                        <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                            <span className="text-sm font-bold text-teal-800 tabular-nums">
                                {formatCurrency(inspectTarget.price)}
                            </span>
                            <Link
                                href={`/admin/item/add-new?gallery_item_id=${inspectTarget.id}`}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                                <Copy className="h-3.5 w-3.5" />
                                Clone Into New Item
                            </Link>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function Gallery(props: GalleryProps) {
    return (
        <AdminShell
            title="Shared Product Gallery"
            subtitle="Browse verified catalog items to inspect or clone directly into another store."
        >
            <Head title="Product Gallery" />
            <GalleryContent {...props} />
        </AdminShell>
    );
}
