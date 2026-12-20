import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import { Download, Star } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

interface ReviewRow {
    id: number;
    delivery_man_id: number;
    order_id?: number | null;
    rating: number;
    comment?: string | null;
    status: boolean;
    created_at?: string | null;
    delivery_man?: { id: number; f_name: string; l_name?: string | null } | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
}

interface ReviewsProps {
    reviews: Paginated<ReviewRow>;
    deliveryMen?: Array<{ id: number; f_name: string; l_name?: string | null }>;
    filters?: {
        search?: string;
        deliveryman_id?: string | number | null;
        order_by?: string | null;
    };
}

function ReviewsContent({ reviews, deliveryMen = [], filters }: ReviewsProps) {
    const toast = useToast();
    const [search, setSearch] = useState(filters?.search ?? '');
    const [dmFilter, setDmFilter] = useState(filters?.deliveryman_id ? String(filters.deliveryman_id) : '');
    const [orderBy, setOrderBy] = useState(filters?.order_by ?? '');

    const applyFilters = (next: { search?: string; deliveryman_id?: string; order_by?: string; page?: number }) => {
        router.get(
            '/admin/users/delivery-man/reviews/list',
            {
                search: next.search ?? search,
                deliveryman_id: (next.deliveryman_id ?? dmFilter) || undefined,
                order_by: (next.order_by ?? orderBy) || undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const columns: ColumnDef<ReviewRow>[] = [
        {
            id: 'order_id',
            header: 'Order',
            accessor: (r) =>
                r.order_id ? (
                    <Link href={`/admin/order/details/${r.order_id}`} className="font-semibold text-teal-700 hover:underline">
                        #{r.order_id}
                    </Link>
                ) : (
                    '—'
                ),
        },
        {
            id: 'delivery_man',
            header: 'Deliveryman',
            accessor: (r) =>
                r.delivery_man ? (
                    <Link
                        href={`/admin/users/delivery-man/preview/${r.delivery_man.id}`}
                        className="font-semibold text-slate-900 hover:text-teal-700"
                    >
                        {r.delivery_man.f_name} {r.delivery_man.l_name ?? ''}
                    </Link>
                ) : (
                    `Rider #${r.delivery_man_id}`
                ),
        },
        {
            id: 'customer',
            header: 'Customer',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">
                        {r.customer ? `${r.customer.f_name ?? ''} ${r.customer.l_name ?? ''}`.trim() || 'Customer' : 'Customer'}
                    </p>
                    {r.customer?.phone && <p className="text-slate-500">{r.customer.phone}</p>}
                </div>
            ),
        },
        {
            id: 'rating',
            header: 'Rating',
            accessor: (r) => (
                <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {r.rating} / 5
                </div>
            ),
        },
        {
            id: 'comment',
            header: 'Customer Review',
            accessor: (r) => <p className="text-xs text-slate-700 max-w-md">{r.comment || 'No written feedback'}</p>,
        },
        {
            id: 'created_at',
            header: 'Date',
            accessor: (r) => <span className="text-xs text-slate-500">{formatDateTime(r.created_at)}</span>,
        },
        {
            id: 'status',
            header: 'Visible',
            align: 'center',
            accessor: (r) => (
                <StatusToggle
                    checked={Boolean(r.status)}
                    label={`Toggle visibility for review #${r.id}`}
                    onToggle={async (next) => {
                        await axios.post(`/admin/users/delivery-man/reviews/status/${r.id}`, {
                            status: next ? 1 : 0,
                        });
                        toast.success('Review visibility updated', `Review #${r.id} is now ${next ? 'Visible' : 'Hidden'}.`);
                        router.reload();
                    }}
                />
            ),
        },
    ];

    return (
        <DataTable
            columns={columns}
            data={reviews.data}
            search={{
                value: search,
                placeholder: 'Search comment, rider, order...',
                onChange: (val) => {
                    setSearch(val);
                    applyFilters({ search: val });
                },
            }}
            toolbarSlot={
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={dmFilter}
                        onChange={(e) => {
                            setDmFilter(e.target.value);
                            applyFilters({ deliveryman_id: e.target.value });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">All Deliverymen</option>
                        {deliveryMen.map((dm) => (
                            <option key={dm.id} value={dm.id}>
                                {dm.f_name} {dm.l_name ?? ''}
                            </option>
                        ))}
                    </select>
                    <select
                        value={orderBy}
                        onChange={(e) => {
                            setOrderBy(e.target.value);
                            applyFilters({ order_by: e.target.value });
                        }}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-700 focus:outline-none"
                    >
                        <option value="">Latest First</option>
                        <option value="desc">Highest Rating</option>
                        <option value="asc">Lowest Rating</option>
                    </select>
                    <a
                        href={`/admin/users/delivery-man/reviews/export?type=excel&deliveryman_id=${dmFilter || 'all'}&order_by=${orderBy}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export XLSX
                    </a>
                </div>
            }
            pagination={{
                currentPage: reviews.current_page,
                perPage: reviews.per_page,
                total: reviews.total,
                lastPage: reviews.last_page,
                onPageChange: (p) => applyFilters({ page: p }),
            }}
            emptyState={{
                icon: <Star className="h-8 w-8" />,
                title: 'No deliveryman reviews found',
                description: 'Customer ratings submitted after deliveries will appear here.',
            }}
        />
    );
}

export default function Reviews(props: ReviewsProps) {
    return (
        <AdminShell
            title="Deliveryman Ratings & Reviews"
            subtitle="Monitor rider service quality and customer delivery feedback."
        >
            <Head title="DM Reviews" />
            <ReviewsContent {...props} />
        </AdminShell>
    );
}
