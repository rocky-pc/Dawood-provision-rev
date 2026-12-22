import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    Calculator,
    Minus,
    Package,
    Plus,
    Save,
    Search,
    ShoppingCart,
    Trash2,
    X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

interface ProductVariantOption {
    type: string;
    price: number;
    stock?: number;
}

interface CatalogProduct {
    id: number;
    name: string;
    price: number;
    discount?: number;
    discount_type?: string;
    tax?: number;
    stock?: number;
    image_full_url?: string | null;
    image?: string | null;
    variations?: ProductVariantOption[] | string | null;
    food_variations?: Array<{ name: string; type: string; values?: Array<{ label: string; optionPrice: number }> }> | string | null;
}

interface EditableCartLine {
    key: string;
    id?: number | null;
    item_id: number;
    name: string;
    image_full_url?: string | null;
    price: number;
    quantity: number;
    discount_on_item: number;
    tax_amount: number;
    total_add_on_price: number;
    variant?: string | null;
    bogo_group_id?: string | null;
    bundle_group_id?: string | null;
    bundle_name?: string | null;
    is_free_item?: boolean;
}

interface OrderEditOrder {
    id: number;
    display_id?: string | null;
    order_status: string;
    order_amount: number;
    delivery_charge?: number;
    total_tax_amount?: number;
    coupon_discount_amount?: number;
    store_discount_amount?: number;
    additional_charge?: number;
    extra_packaging_amount?: number;
    dm_tips?: number;
    store_id?: number | null;
    store?: { id: number; name: string } | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null } | null;
    details?: Array<{
        id: number;
        item_id?: number | null;
        price: number;
        quantity: number;
        discount_on_item?: number;
        tax_amount?: number;
        total_add_on_price?: number;
        variant?: string | null;
        item_details?: unknown;
        bogo_group_id?: string | null;
        bundle_group_id?: string | null;
        bundle_name?: string | null;
        is_free_item?: boolean;
        item?: { id: number; name: string; image_full_url?: string | null } | null;
    }>;
}

interface OrdersEditProps {
    order: OrderEditOrder;
    products?: Paginated<CatalogProduct> | CatalogProduct[];
    cart?: EditableCartLine[];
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

function parseJsonSafe<T>(raw: T | string | null | undefined, fallback: T): T {
    if (raw === null || raw === undefined) return fallback;
    if (typeof raw !== 'string') return raw;
    try {
        return JSON.parse(raw) as T;
    } catch {
        return fallback;
    }
}

function OrdersEditContent({ order, products: initialProducts = [], cart: initialCart }: OrdersEditProps) {
    const toast = useToast();
    const initialProductList = Array.isArray(initialProducts) ? initialProducts : initialProducts.data;

    const [catalog, setCatalog] = useState<CatalogProduct[]>(initialProductList);
    const [keyword, setKeyword] = useState('');
    const [searching, setSearching] = useState(false);

    const [cartLines, setCartLines] = useState<EditableCartLine[]>(() => {
        if (initialCart && initialCart.length > 0) {
            return initialCart.map((c, idx) => ({ ...c, key: c.key || `line-${c.id ?? idx}` }));
        }
        return (order.details ?? []).map((d, idx) => {
            const info = parseJsonSafe<{ name?: string; image_full_url?: string }>(
                d.item_details as string | { name?: string },
                {},
            );
            return {
                key: `detail-${d.id ?? idx}`,
                id: d.id,
                item_id: d.item_id ?? d.id,
                name: d.item?.name ?? info.name ?? `Item #${d.item_id ?? d.id}`,
                image_full_url: d.item?.image_full_url ?? info.image_full_url ?? null,
                price: Number(d.price ?? 0),
                quantity: Number(d.quantity ?? 1),
                discount_on_item: Number(d.discount_on_item ?? 0),
                tax_amount: Number(d.tax_amount ?? 0),
                total_add_on_price: Number(d.total_add_on_price ?? 0),
                variant: d.variant ?? null,
                bogo_group_id: d.bogo_group_id ?? null,
                bundle_group_id: d.bundle_group_id ?? null,
                bundle_name: d.bundle_name ?? null,
                is_free_item: Boolean(d.is_free_item),
            };
        });
    });

    const [editReason, setEditReason] = useState('');
    const [saving, setSaving] = useState(false);
    const [recalculating, setRecalculating] = useState(false);

    // Quick variant modal
    const [variantTarget, setVariantTarget] = useState<CatalogProduct | null>(null);
    const [selectedVariant, setSelectedVariant] = useState<string>('');
    const [addQty, setAddQty] = useState('1');

    const filteredCatalog = useMemo(() => {
        const q = keyword.trim().toLowerCase();
        if (!q) return catalog;
        return catalog.filter((p) => p.name.toLowerCase().includes(q));
    }, [catalog, keyword]);

    const runRemoteSearch = async (q: string) => {
        setKeyword(q);
        if (!order.store_id) return;
        setSearching(true);
        try {
            const { data } = await axios.get<{ items?: CatalogProduct[] }>('/admin/order/search-items', {
                params: { store_id: order.store_id, keyword: q },
            });
            if (Array.isArray(data.items) && data.items.length > 0) {
                setCatalog(data.items);
            }
        } catch {
            // fallback to client-side filter of initial catalog
        } finally {
            setSearching(false);
        }
    };

    const addProductToCart = (product: CatalogProduct, variantLabel?: string, variantPrice?: number, qty = 1) => {
        const basePrice = variantPrice ?? Number(product.price ?? 0);
        const disc =
            product.discount_type === 'percent'
                ? (basePrice * Number(product.discount ?? 0)) / 100
                : Number(product.discount ?? 0);

        setCartLines((prev) => {
            const existingIdx = prev.findIndex(
                (l) => l.item_id === product.id && (l.variant ?? '') === (variantLabel ?? '') && !l.is_free_item,
            );
            if (existingIdx >= 0) {
                return prev.map((l, idx) =>
                    idx === existingIdx ? { ...l, quantity: l.quantity + qty } : l,
                );
            }
            return [
                ...prev,
                {
                    key: `new-${product.id}-${Date.now()}`,
                    id: null,
                    item_id: product.id,
                    name: product.name,
                    image_full_url: product.image_full_url ?? product.image ?? null,
                    price: basePrice,
                    quantity: qty,
                    discount_on_item: Math.max(0, disc) * qty,
                    tax_amount: 0,
                    total_add_on_price: 0,
                    variant: variantLabel ?? null,
                },
            ];
        });
        toast.info('Item added to edit cart', product.name);
    };

    const handlePickProduct = (product: CatalogProduct) => {
        const vars = parseJsonSafe<ProductVariantOption[]>(product.variations, []);
        if (Array.isArray(vars) && vars.length > 0) {
            setVariantTarget(product);
            setSelectedVariant(vars[0].type);
            setAddQty('1');
            return;
        }
        addProductToCart(product, undefined, undefined, 1);
    };

    const confirmVariantAdd = (e: FormEvent) => {
        e.preventDefault();
        if (!variantTarget) return;
        const vars = parseJsonSafe<ProductVariantOption[]>(variantTarget.variations, []);
        const chosen = vars.find((v) => v.type === selectedVariant);
        addProductToCart(variantTarget, chosen?.type, chosen?.price, Math.max(1, Number(addQty || 1)));
        setVariantTarget(null);
    };

    const updateQty = (lineKey: string, nextQty: number) => {
        const clamped = Math.max(1, Math.floor(nextQty));
        setCartLines((prev) =>
            prev.map((l) => {
                if (l.key !== lineKey) return l;
                const unitDiscount = l.quantity > 0 ? l.discount_on_item / l.quantity : 0;
                const unitTax = l.quantity > 0 ? l.tax_amount / l.quantity : 0;
                return {
                    ...l,
                    quantity: clamped,
                    discount_on_item: Number((unitDiscount * clamped).toFixed(2)),
                    tax_amount: Number((unitTax * clamped).toFixed(2)),
                };
            }),
        );
    };

    const removeLine = (line: EditableCartLine) => {
        if (line.bogo_group_id) {
            setCartLines((prev) => prev.filter((l) => l.bogo_group_id !== line.bogo_group_id));
            return;
        }
        if (line.bundle_group_id) {
            setCartLines((prev) => prev.filter((l) => l.bundle_group_id !== line.bundle_group_id));
            return;
        }
        setCartLines((prev) => prev.filter((l) => l.key !== line.key));
    };

    const totals = useMemo(() => {
        const gross = cartLines.reduce((acc, l) => acc + l.price * l.quantity + l.total_add_on_price, 0);
        const itemDiscount = cartLines.reduce((acc, l) => acc + l.discount_on_item, 0);
        const itemTax = cartLines.reduce((acc, l) => acc + l.tax_amount, 0);
        const delivery = Number(order.delivery_charge ?? 0);
        const fees = Number(order.additional_charge ?? 0) + Number(order.extra_packaging_amount ?? 0) + Number(order.dm_tips ?? 0);
        const coupon = Number(order.coupon_discount_amount ?? 0);
        const estimatedTotal = Math.max(0, gross - itemDiscount - coupon + itemTax + delivery + fees);
        const delta = estimatedTotal - Number(order.order_amount ?? 0);
        return { gross, itemDiscount, itemTax, delivery, fees, coupon, estimatedTotal, delta };
    }, [cartLines, order]);

    const handleRecalculate = async () => {
        if (cartLines.length === 0) {
            toast.warning('Cart is empty', 'Add at least one item before recalculating.');
            return;
        }
        setRecalculating(true);
        try {
            await axios.post(`/admin/order/update/${order.id}`, {
                dry_run: true,
                items: cartLines.map((l) => ({
                    id: l.id,
                    item_id: l.item_id,
                    quantity: l.quantity,
                    price: l.price,
                    variant: l.variant,
                })),
            });
            toast.success('Totals recalculated');
        } catch {
            toast.info('Local recalculation updated', `Estimated total: ${formatCurrency(totals.estimatedTotal)}`);
        } finally {
            setRecalculating(false);
        }
    };

    const handleSaveOrder = async (e: FormEvent) => {
        e.preventDefault();
        if (cartLines.length === 0) {
            toast.error('Cannot save empty order', 'Keep at least one item in the order cart.');
            return;
        }
        setSaving(true);
        try {
            await axios.post(`/admin/order/update/${order.id}`, {
                edit_reason: editReason.trim() || undefined,
                reason: editReason.trim() || undefined,
                items: cartLines.map((l) => ({
                    id: l.id,
                    item_id: l.item_id,
                    quantity: l.quantity,
                    price: l.price,
                    variant: l.variant,
                })),
            });
            toast.success('Order updated', `Order #${order.display_id || order.id} saved and logged.`);
            router.visit(`/admin/order/details/${order.id}`);
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save edited order.'));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Store Catalog Picker */}
                <div className="lg:col-span-5 space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-slate-900">Store Catalog</h3>
                            <span className="text-xs text-slate-500">{order.store?.name ?? 'Store'}</span>
                        </div>

                        <div className="relative">
                            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                            <input
                                type="search"
                                value={keyword}
                                onChange={(e) => void runRemoteSearch(e.target.value)}
                                placeholder="Search store items to add..."
                                className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-teal-700 focus:outline-none"
                            />
                        </div>

                        <div className="max-h-[540px] overflow-y-auto divide-y divide-slate-100">
                            {searching && <p className="py-4 text-center text-xs text-slate-400">Searching catalog...</p>}
                            {!searching && filteredCatalog.length === 0 ? (
                                <p className="py-8 text-center text-xs text-slate-500">No items available to add.</p>
                            ) : (
                                filteredCatalog.map((p) => {
                                    const vars = parseJsonSafe<ProductVariantOption[]>(p.variations, []);
                                    return (
                                        <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                {p.image_full_url || p.image ? (
                                                    <img
                                                        src={p.image_full_url || p.image || ''}
                                                        alt={p.name}
                                                        className="h-9 w-9 rounded-lg object-cover border border-slate-200 shrink-0"
                                                    />
                                                ) : (
                                                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                                        <Package className="h-4 w-4" />
                                                    </div>
                                                )}
                                                <div className="min-w-0">
                                                    <p className="text-xs font-semibold text-slate-900 truncate">{p.name}</p>
                                                    <p className="text-[11px] text-slate-500">
                                                        {formatCurrency(p.price)}
                                                        {Array.isArray(vars) && vars.length > 0 ? ` · ${vars.length} variant(s)` : ''}
                                                        {typeof p.stock === 'number' ? ` · Stock: ${p.stock}` : ''}
                                                    </p>
                                                </div>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => handlePickProduct(p)}
                                                className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                                            >
                                                <Plus className="h-3.5 w-3.5" />
                                                Add
                                            </button>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {/* Right: Active Edit Cart + Reason + Recalculate & Save */}
                <form onSubmit={handleSaveOrder} className="lg:col-span-7 space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                            <div className="flex items-center gap-2">
                                <ShoppingCart className="h-4 w-4 text-teal-700" />
                                <h3 className="text-sm font-semibold text-slate-900">
                                    Edited Cart ({cartLines.length} line{cartLines.length === 1 ? '' : 's'})
                                </h3>
                            </div>
                            <StatusBadge status={order.order_status} />
                        </div>

                        <div className="divide-y divide-slate-100">
                            {cartLines.length === 0 ? (
                                <p className="px-5 py-10 text-center text-xs text-slate-500">
                                    Cart is empty. Add items from the store catalog on the left.
                                </p>
                            ) : (
                                cartLines.map((line) => (
                                    <div key={line.key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
                                        <div className="flex items-center gap-3 min-w-0 flex-1">
                                            {line.image_full_url ? (
                                                <img
                                                    src={line.image_full_url}
                                                    alt={line.name}
                                                    className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0"
                                                />
                                            ) : (
                                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                                                    <Package className="h-4 w-4" />
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <p className="text-xs font-semibold text-slate-900 truncate">{line.name}</p>
                                                <p className="text-[11px] text-slate-500">
                                                    {formatCurrency(line.price)} each
                                                    {line.variant ? ` · ${line.variant}` : ''}
                                                    {line.bundle_name ? ` · Bundle: ${line.bundle_name}` : ''}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-3">
                                            <div className="inline-flex items-center rounded-lg border border-slate-300 bg-white">
                                                <button
                                                    type="button"
                                                    onClick={() => updateQty(line.key, line.quantity - 1)}
                                                    className="p-1.5 text-slate-600 hover:bg-slate-100"
                                                    aria-label="Decrease quantity"
                                                >
                                                    <Minus className="h-3.5 w-3.5" />
                                                </button>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    value={line.quantity}
                                                    onChange={(e) => updateQty(line.key, Number(e.target.value || 1))}
                                                    className="w-12 border-x border-slate-200 py-1 text-center text-xs font-semibold tabular-nums focus:outline-none"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => updateQty(line.key, line.quantity + 1)}
                                                    className="p-1.5 text-slate-600 hover:bg-slate-100"
                                                    aria-label="Increase quantity"
                                                >
                                                    <Plus className="h-3.5 w-3.5" />
                                                </button>
                                            </div>

                                            <div className="w-20 text-right text-xs font-semibold tabular-nums text-slate-900">
                                                {formatCurrency(line.price * line.quantity - line.discount_on_item)}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => removeLine(line)}
                                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                                title="Remove item"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>

                    <FormSection title="Audit Note & Recalculation" columns={1}>
                        <FormField
                            name="edit_reason"
                            label="Edit Reason Note (recorded in OrderEditLog)"
                            hint="Explain why items or quantities were modified (e.g. customer requested replacement)."
                        >
                            <textarea
                                id="edit_reason"
                                rows={2}
                                value={editReason}
                                onChange={(e) => setEditReason(e.target.value)}
                                placeholder="e.g. Replaced out-of-stock item with alternative per customer call"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-1.5 text-xs">
                            <div className="flex justify-between text-slate-600">
                                <span>New Items Gross</span>
                                <span className="tabular-nums">{formatCurrency(totals.gross)}</span>
                            </div>
                            <div className="flex justify-between text-emerald-700">
                                <span>Discounts & Coupon</span>
                                <span className="tabular-nums">-{formatCurrency(totals.itemDiscount + totals.coupon)}</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                                <span>Delivery & Platform Fees</span>
                                <span className="tabular-nums">{formatCurrency(totals.delivery + totals.fees)}</span>
                            </div>
                            <div className="flex justify-between text-slate-600">
                                <span>Estimated Tax</span>
                                <span className="tabular-nums">{formatCurrency(totals.itemTax)}</span>
                            </div>
                            <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900">
                                <span>Recalculated Total</span>
                                <span className="tabular-nums">{formatCurrency(totals.estimatedTotal)}</span>
                            </div>
                            <div className="flex justify-between text-[11px] text-slate-500">
                                <span>Original Order Total: {formatCurrency(order.order_amount)}</span>
                                <span
                                    className={`font-semibold tabular-nums ${
                                        totals.delta > 0
                                            ? 'text-amber-700'
                                            : totals.delta < 0
                                              ? 'text-emerald-700'
                                              : 'text-slate-500'
                                    }`}
                                >
                                    Delta: {totals.delta >= 0 ? '+' : ''}
                                    {formatCurrency(totals.delta)}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                                type="button"
                                disabled={recalculating}
                                onClick={() => void handleRecalculate()}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <Calculator className="h-3.5 w-3.5" />
                                {recalculating ? 'Recalculating...' : 'Recalculate'}
                            </button>
                            <button
                                type="submit"
                                disabled={saving || cartLines.length === 0}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                <Save className="h-3.5 w-3.5" />
                                {saving ? 'Saving Order...' : 'Save Order Changes'}
                            </button>
                        </div>
                    </FormSection>
                </form>
            </div>

            {/* Variant Selection Modal */}
            {variantTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={confirmVariantAdd}
                        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">{variantTarget.name}</h3>
                            <button type="button" onClick={() => setVariantTarget(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <FormField name="variant_type" label="Choose Variant" required>
                            <select
                                id="variant_type"
                                value={selectedVariant}
                                onChange={(e) => setSelectedVariant(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            >
                                {parseJsonSafe<ProductVariantOption[]>(variantTarget.variations, []).map((v) => (
                                    <option key={v.type} value={v.type}>
                                        {v.type} — {formatCurrency(v.price)}
                                        {typeof v.stock === 'number' ? ` (Stock ${v.stock})` : ''}
                                    </option>
                                ))}
                            </select>
                        </FormField>

                        <FormField name="add_qty" label="Quantity" required>
                            <input
                                id="add_qty"
                                type="number"
                                min={1}
                                value={addQty}
                                onChange={(e) => setAddQty(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setVariantTarget(null)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                                Add to Order
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default function Edit(props: OrdersEditProps) {
    const { order } = props;
    return (
        <AdminShell
            title={`Edit Order #${order.display_id || order.id}`}
            subtitle={`Modify line items, quantities, and log changes for ${order.store?.name ?? 'Store'}.`}
            actions={
                <Link
                    href={`/admin/order/details/${order.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Order 360
                </Link>
            }
        >
            <Head title={`Edit Order #${order.display_id || order.id}`} />
            <OrdersEditContent {...props} />
        </AdminShell>
    );
}
