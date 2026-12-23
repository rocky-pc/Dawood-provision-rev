import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import { Boxes, Download, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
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

interface BundleItemLine {
    id?: number;
    item_id: number;
    quantity: number;
    item_name?: string;
    unit_price: number;
    item_price?: number;
}

interface BundleRow {
    id: number;
    store_id: number;
    name: string;
    description?: string | null;
    image_full_url?: string | null;
    start_date: string;
    end_date: string;
    base_price: number;
    discount_percentage: number;
    discounted_price: number;
    status: boolean;
    store?: { id: number; name: string } | null;
    items?: BundleItemLine[];
    translations?: TranslationEntry[];
}

interface BundlesProps {
    bundles: Paginated<BundleRow> | BundleRow[];
    stores?: Array<{ id: number; name: string }>;
    catalogItems?: Array<{ id: number; store_id: number; name: string; price: number }>;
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

function BundlesContent({ bundles, stores = [], catalogItems = [], filters }: BundlesProps) {
    const toast = useToast();
    const { languages } = usePage<SharedPageProps>().props;
    const locales: LanguageOption[] = useMemo(
        () => (languages && languages.length > 0 ? languages : [{ code: 'default', label: 'Default' }, { code: 'en', label: 'English (EN)' }]),
        [languages],
    );

    const rows = unwrapRows(bundles);
    const pagination = !Array.isArray(bundles) ? bundles : null;

    const [search, setSearch] = useState(filters?.search ?? '');
    const [activeLocale, setActiveLocale] = useState(locales[0]?.code ?? 'default');
    const [editingId, setEditingId] = useState<number | null>(null);
    const [deleteId, setDeleteId] = useState<number | null>(null);
    const [saving, setSaving] = useState(false);

    const [names, setNames] = useState<Record<string, string>>({});
    const [descriptions, setDescriptions] = useState<Record<string, string>>({});
    const [storeId, setStoreId] = useState<string>(stores[0]?.id ? String(stores[0].id) : '');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [discountPct, setDiscountPct] = useState('15');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [pickerItemId, setPickerItemId] = useState('');
    const [lines, setLines] = useState<BundleItemLine[]>([]);

    const storeCatalogItems = useMemo(() => {
        if (!storeId) return catalogItems;
        return catalogItems.filter((it) => String(it.store_id) === storeId);
    }, [catalogItems, storeId]);

    const basePrice = useMemo(
        () => lines.reduce((sum, l) => sum + Number(l.unit_price || 0) * Number(l.quantity || 1), 0),
        [lines],
    );

    const discountedPrice = useMemo(() => {
        const pct = Math.min(100, Math.max(0, Number(discountPct || 0)));
        return Math.max(0, basePrice * (1 - pct / 100));
    }, [basePrice, discountPct]);

    const applySearch = (val: string, page?: number) => {
        router.get('/admin/bundle', { search: val || undefined, page }, { preserveState: true, replace: true });
    };

    const addItemLine = () => {
        if (!pickerItemId) return;
        const found = storeCatalogItems.find((it) => String(it.id) === pickerItemId);
        if (!found) return;
        setLines((prev) => {
            const existing = prev.find((l) => l.item_id === found.id);
            if (existing) {
                return prev.map((l) => (l.item_id === found.id ? { ...l, quantity: l.quantity + 1 } : l));
            }
            return [
                ...prev,
                {
                    item_id: found.id,
                    item_name: found.name,
                    quantity: 1,
                    unit_price: Number(found.price || 0),
                },
            ];
        });
        setPickerItemId('');
    };

    const resetForm = () => {
        setEditingId(null);
        setNames({});
        setDescriptions({});
        setStoreId(stores[0]?.id ? String(stores[0].id) : '');
        setStartDate('');
        setEndDate('');
        setDiscountPct('15');
        setImageFile(null);
        setLines([]);
    };

    const startEdit = (row: BundleRow) => {
        setEditingId(row.id);
        const nameMap: Record<string, string> = {};
        const descMap: Record<string, string> = {};
        locales.forEach((loc, idx) => {
            if (idx === 0 || loc.code === 'default') {
                nameMap[loc.code] = row.name;
                descMap[loc.code] = row.description ?? '';
            } else {
                nameMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'name')?.value ?? '';
                descMap[loc.code] = row.translations?.find((t) => t.locale === loc.code && t.key === 'description')?.value ?? '';
            }
        });
        setNames(nameMap);
        setDescriptions(descMap);
        setStoreId(String(row.store_id ?? ''));
        setStartDate(row.start_date ? row.start_date.slice(0, 16) : '');
        setEndDate(row.end_date ? row.end_date.slice(0, 16) : '');
        setDiscountPct(String(row.discount_percentage ?? 0));
        setLines(
            (row.items ?? []).map((it) => ({
                item_id: it.item_id,
                item_name: it.item_name ?? `Item #${it.item_id}`,
                quantity: it.quantity,
                unit_price: Number(it.unit_price || 0),
            })),
        );
        setImageFile(null);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const primaryCode = locales[0]?.code ?? 'default';
        const defaultName = (names[primaryCode] ?? '').trim();

        if (!defaultName || !storeId) {
            toast.error('Missing fields', 'Enter bundle name and select a store.');
            return;
        }
        if (lines.length < 2) {
            toast.error('Bundle items required', 'Add at least 2 item lines (or 2+ total units) to build a bundle.');
            return;
        }
        if (!startDate || !endDate || endDate <= startDate) {
            toast.error('Invalid dates', 'Select valid start and end date/time.');
            return;
        }

        const fd = new FormData();
        fd.append('name', defaultName);
        fd.append('description', (descriptions[primaryCode] ?? '').trim());
        locales.forEach((loc) => {
            fd.append('lang[]', loc.code);
            fd.append('name_translations[]', names[loc.code] ?? (loc.code === primaryCode ? defaultName : ''));
            fd.append('description_translations[]', descriptions[loc.code] ?? '');
        });
        fd.append('store_id', storeId);
        fd.append('start_date', startDate);
        fd.append('end_date', endDate);
        fd.append('discount_percentage', discountPct || '0');
        lines.forEach((l, idx) => {
            fd.append(`items[${idx}][item_id]`, String(l.item_id));
            fd.append(`items[${idx}][quantity]`, String(l.quantity));
        });
        if (imageFile) fd.append('image', imageFile);

        setSaving(true);
        try {
            if (editingId) {
                await axios.post(`/admin/bundle/update/${editingId}`, fd);
                toast.success('Bundle updated');
            } else {
                await axios.post('/admin/bundle/store', fd);
                toast.success('Bundle created');
            }
            resetForm();
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save product bundle.'));
        } finally {
            setSaving(false);
        }
    };

    const columns: ColumnDef<BundleRow>[] = [
        {
            id: 'name',
            header: 'Bundle Package',
            accessor: (b) => (
                <div className="flex items-center gap-3">
                    {b.image_full_url ? (
                        <img src={b.image_full_url} alt={b.name} className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0" />
                    ) : (
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-teal-50 text-teal-700 shrink-0">
                            <Layers className="h-4 w-4" />
                        </div>
                    )}
                    <div>
                        <p className="font-semibold text-slate-900">{b.name}</p>
                        <p className="text-xs text-slate-500">
                            {b.store?.name ?? `Store #${b.store_id}`} · {b.items?.length ?? 0} item lines
                        </p>
                    </div>
                </div>
            ),
        },
        {
            id: 'pricing',
            header: 'Bundle Pricing',
            align: 'right',
            accessor: (b) => (
                <div className="text-xs tabular-nums">
                    <p className="font-bold text-teal-800">{formatCurrency(b.discounted_price)}</p>
                    <p className="text-slate-400">
                        <span className="line-through">{formatCurrency(b.base_price)}</span> · -{b.discount_percentage}%
                    </p>
                </div>
            ),
        },
        {
            id: 'schedule',
            header: 'Validity',
            accessor: (b) => (
                <div className="text-xs tabular-nums text-slate-600">
                    <p>{formatDateTime(b.start_date)}</p>
                    <p className="text-slate-400">to {formatDateTime(b.end_date)}</p>
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            accessor: (b) => (
                <div className="flex items-center gap-2">
                    <StatusToggle
                        checked={Boolean(b.status)}
                        label={`Toggle bundle ${b.name}`}
                        onToggle={async (next) => {
                            await axios.post(`/admin/bundle/status/${b.id}`, { status: next ? 1 : 0 });
                            toast.success('Bundle status updated');
                            router.reload();
                        }}
                    />
                    <StatusBadge status={b.status ? 'approved' : 'denied'} label={b.status ? 'Active' : 'Inactive'} />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (b) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => startEdit(b)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteId(b.id)}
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
                    title={editingId ? 'Edit Product Bundle' : 'Create Product Bundle'}
                    description="Combine multiple items from a store into a discounted combo package."
                    columns={3}
                >
                    <div className="md:col-span-3">
                        <MultiLangTabs locales={locales} activeLocale={activeLocale} onLocaleChange={setActiveLocale}>
                            {(loc) => (
                                <div className="grid gap-4 md:grid-cols-2">
                                    <FormField name={`name_${loc.code}`} label={`Bundle Name (${loc.label})`} required={loc.code === locales[0]?.code}>
                                        <input
                                            id={`name_${loc.code}`}
                                            type="text"
                                            value={names[loc.code] ?? ''}
                                            onChange={(e) => setNames((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="e.g. Family Breakfast Combo"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                    <FormField name={`desc_${loc.code}`} label={`Description (${loc.label})`}>
                                        <input
                                            id={`desc_${loc.code}`}
                                            type="text"
                                            value={descriptions[loc.code] ?? ''}
                                            onChange={(e) => setDescriptions((prev) => ({ ...prev, [loc.code]: e.target.value }))}
                                            placeholder="Included items & value highlights"
                                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                        />
                                    </FormField>
                                </div>
                            )}
                        </MultiLangTabs>
                    </div>

                    <FormField name="store_id" label="Store" required>
                        <select
                            id="store_id"
                            value={storeId}
                            onChange={(e) => {
                                setStoreId(e.target.value);
                                setLines([]);
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                            <option value="">Select store...</option>
                            {stores.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.name}
                                </option>
                            ))}
                        </select>
                    </FormField>

                    <FormField name="discount_percentage" label="Bundle Discount (%)" required>
                        <input
                            id="discount_percentage"
                            type="number"
                            step="0.1"
                            min="1"
                            max="95"
                            required
                            value={discountPct}
                            onChange={(e) => setDiscountPct(e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                    </FormField>

                    <FormField name="image" label="Bundle Image">
                        <input
                            id="image"
                            type="file"
                            accept="image/*"
                            onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                            className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700"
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

                    {/* Multi-item Bundle Line Picker */}
                    <div className="md:col-span-3 rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <p className="text-xs font-semibold text-slate-800">Multi-Item Bundle Line Picker *</p>
                                <p className="text-[11px] text-slate-500">Pick products from the selected store and set quantities.</p>
                            </div>
                            <div className="flex items-center gap-3 rounded-lg bg-white px-3 py-1.5 border border-slate-200 text-xs tabular-nums">
                                <span className="text-slate-500">
                                    Base: <strong>{formatCurrency(basePrice)}</strong>
                                </span>
                                <span className="text-amber-700">
                                    Discount: <strong>-{discountPct || 0}%</strong>
                                </span>
                                <span className="text-teal-800 font-bold">
                                    Bundle Price: {formatCurrency(discountedPrice)}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                value={pickerItemId}
                                onChange={(e) => setPickerItemId(e.target.value)}
                                className="flex-1 min-w-[220px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                            >
                                <option value="">Select product to add...</option>
                                {storeCatalogItems.map((it) => (
                                    <option key={it.id} value={it.id}>
                                        {it.name} — {formatCurrency(it.price)}
                                    </option>
                                ))}
                            </select>
                            <button
                                type="button"
                                onClick={addItemLine}
                                disabled={!pickerItemId}
                                className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                            >
                                <Plus className="h-3.5 w-3.5" />
                                Add Line
                            </button>
                        </div>

                        {lines.length > 0 && (
                            <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                                {lines.map((line, idx) => (
                                    <div key={line.item_id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
                                        <span className="font-medium text-slate-900 flex-1">
                                            {line.item_name ?? `Item #${line.item_id}`}
                                        </span>
                                        <span className="text-slate-500 tabular-nums">{formatCurrency(line.unit_price)} ea</span>
                                        <input
                                            type="number"
                                            min="1"
                                            value={line.quantity}
                                            onChange={(e) => {
                                                const qty = Math.max(1, Number(e.target.value || 1));
                                                setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: qty } : x)));
                                            }}
                                            className="w-16 rounded border border-slate-300 px-2 py-1 text-center tabular-nums"
                                        />
                                        <span className="w-20 text-right font-semibold text-slate-900 tabular-nums">
                                            {formatCurrency(line.unit_price * line.quantity)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                                            className="text-slate-400 hover:text-rose-600"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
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
                        {saving ? 'Saving...' : editingId ? 'Update Bundle' : 'Create Bundle'}
                    </button>
                </div>
            </form>

            <DataTable
                columns={columns}
                data={rows}
                search={{
                    value: search,
                    placeholder: 'Search bundles...',
                    onChange: (val) => {
                        setSearch(val);
                        applySearch(val);
                    },
                }}
                toolbarSlot={
                    <a
                        href="/admin/bundle/export"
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
                    icon: <Boxes className="h-8 w-8" />,
                    title: 'No product bundles yet',
                    description: 'Build multi-item combo packages with automatic bundle discount pricing.',
                }}
            />

            <ConfirmModal
                open={deleteId !== null}
                onOpenChange={(o) => !o && setDeleteId(null)}
                title="Delete Bundle"
                description="Delete this product bundle? Customers will no longer see it on the storefront."
                confirmLabel="Delete Bundle"
                tone="danger"
                onConfirm={async () => {
                    if (deleteId) {
                        router.delete(`/admin/bundle/delete/${deleteId}`, {
                            onSuccess: () => toast.success('Bundle deleted'),
                        });
                    }
                }}
            />
        </div>
    );
}

export default function Bundles(props: BundlesProps) {
    return (
        <AdminShell
            title="Product Bundles"
            subtitle="Assemble multi-item store bundles with automatic discounted combo pricing."
        >
            <Head title="Product Bundles" />
            <BundlesContent {...props} />
        </AdminShell>
    );
}
