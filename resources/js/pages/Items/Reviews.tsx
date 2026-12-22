import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Download, MessageSquare, Star } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface ReviewRow {
    id: number;
    item_id?: number | null;
    rating: number;
    comment?: string | null;
    status: boolean;
    created_at?: string | null;
    item_name?: string | null;
    store_name?: string | null;
    customer_f_name?: string | null;
    customer_l_name?: string | null;
    item?: { id: number; name: string } | null;
    store?: { id: number; name: string } | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    order_id?: number | null;
}

interface ReviewsProps {
    reviews: Paginated<ReviewRow> | ReviewRow[];
    summary?: {
        total?: number;
        avg_rating?: number;
        hidden?: number;
    };
    filters?: {
        search?: string;
        rating?: string;
        status?: string;
    };
}

function unwrapRows<T>(source: Paginated<T> | T[]): T[] {
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as { message?: string } | undefined;
        if (data?.message) return data.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function ReviewsContent({ reviews, summary, filters }: ReviewsProps) {
    const toast = useToast();
    const rows = unwrapRows(reviews);
    const pagination = !Array.isArray(reviews) ? reviews : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [ratingFilter, setRatingFilter] = useState(filters?.rating ?? '');

    const applyFilters = (next: { search?: string; rating?: string; page?: number }) => {
        router.get(
            '/admin/item/reviews',
            {
                search: (next.search ?? search) || undefined,
                rating: (next.rating ?? ratingFilter) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<ReviewRow>[] = [
        {
            id: 'item',
            header: 'Product & Store',
            accessor: (r) => {
                const itemName = r.item?.name ?? r.item_name ?? 'Item';
                const itemId = r.item?.id ?? r.item_id;
                return (
                    <div>
                        {itemId ? (
                            <Link href={`/admin/item/view/${itemId}`} className="font-semibold text-slate-900 hover:text-teal-700">
                                {itemName}
                            </Link>
                        ) : (
                            <span className="font-semibold text-slate-900">{itemName}</span>
                        )}
                        <p className="text-xs text-slate-500">{r.store?.name ?? r.store_name ?? '—'}</p>
                    </div>
                );
            },
        },
        {
            id: 'customer',
            header: 'Customer',
            accessor: (r) => {
                const first = r.customer?.f_name ?? r.customer_f_name ?? '';
                const last = r.customer?.l_name ?? r.customer_l_name ?? '';
                const full = `${first} ${last}`.trim();
                return (
                    <div className="text-xs">
                        <p className="font-medium text-slate-800">{full || 'Customer'}</p>
                        {r.order_id && <p className="text-slate-400">Order #{r.order_id}</p>}
                    </div>
                );
            },
        },
        {
            id: 'rating',
            header: 'Rating & Comment',
            accessor: (r) => (
                <div className="space-y-1 max-w-md">
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-800">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {r.rating}/5
                    </span>
                    <p className="text-xs text-slate-600 line-clamp-2">{r.comment || 'No written review.'}</p>
                </div>
            ),
        },
        {
            id: 'created',
            header: 'Submitted',
            accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>,
        },
        {
            id: 'status',
            header: 'Visibility',
            accessor: (r) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(r.status)}
                        label={`Toggle visibility for review #${r.id}`}
                        onToggle={async (next) => {
                            try {
                                await axios.post(`/admin/item/reviews/status/${r.id}`, { status: next ? 1 : 0 });
                                toast.success('Review visibility updated');
                                router.reload();
                            } catch (err) {
                                throw new Error(extractAxiosError(err, 'Unable to update review visibility.'));
                            }
                        }}
                    />
                    <StatusBadge status={r.status ? 'online' : 'offline'} label={r.status ? 'Visible' : 'Hidden'} />
                </div>
            ),
        },
    ];

    return (
        <div className="space-y-5">
            {summary && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs font-medium text-slate-500">Total Reviews</p>
                        <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{summary.total ?? rows.length}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs font-medium text-slate-500">Average Rating</p>
                        <p className="mt-1 text-xl font-bold text-amber-600 tabular-nums">
                            {Number(summary.avg_rating ?? 0).toFixed(2)} ★
                        </p>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
                        <p className="text-xs font-medium text-slate-500">Hidden Reviews</p>
                        <p className="mt-1 text-xl font-bold text-slate-700 tabular-nums">{summary.hidden ?? 0}</p>
                    </div>
                </div>
            )}

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search item, customer, or review text...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex items-center gap-2">
                        <select
                            value={ratingFilter}
                            onChange={(e) => {
                                setRatingFilter(e.target.value);
                                applyFilters({ rating: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by rating"
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="">All Ratings</option>
                            {[5, 4, 3, 2, 1].map((n) => (
                                <option key={n} value={String(n)}>
                                    {n} Stars
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/item/reviews-export?type=xlsx"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <Download className="h-3.5 w-3.5" />
                            Export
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
                    icon: <MessageSquare className="h-8 w-8" />,
                    title: 'No item reviews found',
                    description: 'Customer ratings and comments will appear here.',
                }}
            />
        </div>
    );
}

export default function Reviews(props: ReviewsProps) {
    return (
        <AdminShell
            title="Item Reviews & Moderation"
            subtitle="Monitor customer product ratings and toggle review visibility."
        >
            <Head title="Item Reviews" />
            <ReviewsContent {...props} />
        </AdminShell>
    );
}
