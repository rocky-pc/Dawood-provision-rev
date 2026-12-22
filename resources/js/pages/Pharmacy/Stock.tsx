import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import { AlertTriangle, Boxes, Check, Download, Loader2, Pill } from 'lucide-react';
import { useState } from 'react';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { Paginated } from '@/types';

interface StockRow {
    id: number;
    item_id: number;
    store_id: number;
    stock: number;
    item?: { id: number; name: string; pharmacy_item_details?: { strength?: string | null } | null } | null;
    store?: { id: number; name: string; zone?: { id: number; name: string } | null } | null;
}

interface PharmacyStockProps {
    storeItems: Paginated<StockRow> | StockRow[];
    zones?: Array<{ id: number; name: string }>;
    stores?: Array<{ id: number; name: string; zone_id?: number }>;
    filters?: {
        search?: string;
        zone_id?: string | number | null;
        store_id?: string | number | null;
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

function StockContent({ storeItems, zones = [], stores = [], filters }: PharmacyStockProps) {
    const toast = useToast();
    const rows = unwrapRows(storeItems);
    const pagination = !Array.isArray(storeItems) ? storeItems : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [zoneFilter, setZoneFilter] = useState(filters?.zone_id ? String(filters.zone_id) : 'all');
    const [storeFilter, setStoreFilter] = useState(filters?.store_id ? String(filters.store_id) : 'all');
    const [draftStock, setDraftStock] = useState<Record<number, string>>({});
    const [busyId, setBusyId] = useState<number | null>(null);

    const applyFilters = (next: { search?: string; zone_id?: string; store_id?: string; page?: number }) => {
        router.get(
            '/admin/pharmacy-item/stock',
            {
                search: (next.search ?? search) || undefined,
                zone_id: (next.zone_id ?? zoneFilter) !== 'all' ? next.zone_id ?? zoneFilter : undefined,
                store_id: (next.store_id ?? storeFilter) !== 'all' ? next.store_id ?? storeFilter : undefined,
                page: next.page,
            },
            { preserveState: true, replace: true },
        );
    };

    const restock = async (row: StockRow) => {
        const raw = draftStock[row.id] ?? String(row.stock ?? 0);
        const qty = Number(raw);
        if (!Number.isFinite(qty) || qty < 0) {
            toast.error('Invalid quantity', 'Enter a non-negative stock quantity.');
            return;
        }
        setBusyId(row.id);
        try {
            await axios.post('/admin/pharmacy-item/stock/update', {
                store_item_id: row.id,
                stock: Math.floor(qty),
            });
            toast.success('Stock restocked', `${row.item?.name ?? 'Medicine'} updated to ${Math.floor(qty)}.`);
            router.reload();
        } catch (err) {
            toast.error('Restock failed', extractAxiosError(err, 'Unable to update stock.'));
        } finally {
            setBusyId(null);
        }
    };

    const filteredStores = stores.filter((s) => zoneFilter === 'all' || !s.zone_id || String(s.zone_id) === zoneFilter);

    const columns: ColumnDef<StockRow>[] = [
        {
            id: 'medicine',
            header: 'Medicine',
            accessor: (r) => (
                <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
                        <Pill className="h-4 w-4" />
                    </div>
                    <div>
                        <p className="font-semibold text-slate-900">{r.item?.name ?? `Medicine #${r.item_id}`}</p>
                        {r.item?.pharmacy_item_details?.strength && (
                            <p className="text-xs text-slate-500">{r.item.pharmacy_item_details.strength}</p>
                        )}
                    </div>
                </div>
            ),
        },
        {
            id: 'store',
            header: 'Pharmacy Store & Zone',
            accessor: (r) => (
                <div className="text-xs">
                    <p className="font-medium text-slate-800">{r.store?.name ?? `Store #${r.store_id}`}</p>
                    <p className="text-slate-500">{r.store?.zone?.name ?? '—'}</p>
                </div>
            ),
        },
        {
            id: 'current',
            header: 'Current Stock',
            align: 'center',
            accessor: (r) => (
                <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums ${
                        Number(r.stock) <= 0
                            ? 'bg-rose-50 text-rose-700'
                            : Number(r.stock) <= 10
                              ? 'bg-amber-50 text-amber-800'
                              : 'bg-emerald-50 text-emerald-800'
                    }`}
                >
                    {Number(r.stock) <= 10 && <AlertTriangle className="h-3 w-3" />}
                    {r.stock ?? 0}
                </span>
            ),
        },
        {
            id: 'restock',
            header: 'Inline Restock',
            align: 'right',
            accessor: (r) => {
                const val = draftStock[r.id] ?? String(r.stock ?? 0);
                const busy = busyId === r.id;
                return (
                    <div className="inline-flex items-center gap-1.5">
                        <input
                            type="number"
                            min="0"
                            value={val}
                            onChange={(e) => setDraftStock((prev) => ({ ...prev, [r.id]: e.target.value }))}
                            aria-label={`Restock quantity for ${r.item?.name ?? r.id}`}
                            className="w-20 rounded-lg border border-slate-300 px-2.5 py-1 text-xs tabular-nums text-right"
                        />
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void restock(r)}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                            Restock
                        </button>
                    </div>
                );
            },
        },
    ];

    return (
        <div className="space-y-5">
            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search low-stock medicines...',
                    onChange: (val) => {
                        setSearch(val);
                        applyFilters({ search: val, page: 1 });
                    },
                }}
                toolbarSlot={
                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={zoneFilter}
                            onChange={(e) => {
                                setZoneFilter(e.target.value);
                                setStoreFilter('all');
                                applyFilters({ zone_id: e.target.value, store_id: 'all', page: 1 });
                            }}
                            aria-label="Filter by zone"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="all">All Zones</option>
                            {zones.map((z) => (
                                <option key={z.id} value={z.id}>
                                    {z.name}
                                </option>
                            ))}
                        </select>
                        <select
                            value={storeFilter}
                            onChange={(e) => {
                                setStoreFilter(e.target.value);
                                applyFilters({ store_id: e.target.value, page: 1 });
                            }}
                            aria-label="Filter by store"
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700"
                        >
                            <option value="all">All Pharmacy Stores</option>
                            {filteredStores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                        <a
                            href="/admin/pharmacy-item/stock/export?type=xlsx"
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
                    icon: <Boxes className="h-8 w-8" />,
                    title: 'All pharmacy stock healthy',
                    description: 'No low-stock pharmacy store items require restocking.',
                }}
            />
        </div>
    );
}

export default function Stock(props: PharmacyStockProps) {
    return (
        <AdminShell
            title="Pharmacy Low-Stock & Restock"
            subtitle="Monitor low-stock pharmacy items across Singapore zones and restock inline."
        >
            <Head title="Pharmacy Stock" />
            <StockContent {...props} />
        </AdminShell>
    );
}
