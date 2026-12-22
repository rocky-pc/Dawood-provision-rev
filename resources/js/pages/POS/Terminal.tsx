import { Head, router } from '@inertiajs/react';
import axios from 'axios';
import {
    Banknote,
    CheckCircle2,
    Clock,
    CreditCard,
    FileText,
    Loader2,
    MapPin,
    Minus,
    Package,
    Plus,
    Printer,
    Search,
    ShoppingCart,
    Store as StoreIcon,
    Trash2,
    UserPlus,
    Wallet,
    X,
    Zap,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { FormField } from '@/components/ui/FormSection';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency } from '@/lib/format';
import type { Paginated } from '@/types';

type OrderTypeChoice = 'take_away' | 'delivery';
type SpeedTierChoice = 'standard' | 'express' | 'slightly_delay';
type PaymentChoice = 'cash' | 'card' | 'wallet';

interface StoreOption {
    id: number;
    name: string;
    zone_id?: number | null;
    module_id?: number | null;
    delivery_time?: string | null;
}

interface CategoryOption {
    id: number;
    name: string;
}

interface PosAddonOption {
    id: number;
    name: string;
    price: number;
}

interface PosMatrixVariation {
    type: string;
    price: number;
    stock?: number;
}

interface PosFoodVariationGroup {
    name: string;
    type: 'single' | 'multi' | string;
    required?: 'on' | 'off' | boolean;
    min?: number | string;
    max?: number | string;
    values?: Array<{ label: string; optionPrice: number | string }>;
}

interface PosProductRow {
    id: number;
    name: string;
    price: number;
    discount?: number;
    discount_type?: 'percent' | 'amount' | string;
    stock?: number | null;
    maximum_cart_quantity?: number | null;
    image_full_url?: string | null;
    image?: string | null;
    category_id?: number | null;
    variations?: PosMatrixVariation[] | string | null;
    food_variations?: PosFoodVariationGroup[] | string | null;
    addons_list?: PosAddonOption[];
    add_ons?: unknown;
}

interface PosCustomerOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    text?: string | null;
    phone?: string | null;
    email?: string | null;
    wallet_balance?: number;
    pro_status?: boolean;
}

interface CoverageItem {
    id: number;
    name?: string;
    area_name?: string;
    code?: string;
    zip_code?: string;
}

interface CoveragePayload {
    type: 'area_wise' | 'zip_code_wise' | string | null;
    coverage: CoverageItem[];
}

interface PosCartLine {
    key: string;
    item_id: number;
    name: string;
    image_full_url?: string | null;
    unit_price: number;
    discount_per_unit: number;
    quantity: number;
    variant?: string | null;
    food_variations?: Array<{ name: string; values: { label: string[] } }>;
    addons?: Array<{ id: number; name: string; price: number; quantity: number }>;
}

interface PosQuoteSummary {
    subtotal: number;
    item_discount: number;
    extra_discount: number;
    pro_discount?: number;
    delivery_charge: number;
    surge_amount?: number;
    delivery_type_charge?: number;
    tax_amount: number;
    total: number;
    eta_window?: string | null;
}

interface PosTerminalProps {
    stores?: StoreOption[];
    selectedStore?: StoreOption | null;
    store?: StoreOption | null;
    categories?: CategoryOption[];
    products?: Paginated<PosProductRow> | PosProductRow[];
    customers?: PosCustomerOption[];
    coverage?: CoveragePayload | null;
    lastOrder?: { id: number; display_id?: string | null; order_amount?: number } | null;
    filters?: {
        store_id?: string | number | null;
        category_id?: string | number | null;
        search?: string;
    };
}

function unwrapRows<T>(source?: Paginated<T> | T[]): T[] {
    if (!source) return [];
    return Array.isArray(source) ? source : source.data;
}

function extractAxiosError(err: unknown, fallback: string): string {
    if (axios.isAxiosError(err)) {
        const data = err.response?.data as
            | { message?: string; errors?: Record<string, string[]> | Array<{ message?: string }> }
            | undefined;
        if (data?.errors) {
            if (Array.isArray(data.errors) && data.errors[0]?.message) return data.errors[0].message;
            if (!Array.isArray(data.errors)) {
                const first = Object.keys(data.errors)[0];
                if (first && data.errors[first]?.[0]) return data.errors[first][0];
            }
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

function computeUnitDiscount(price: number, discount = 0, discountType = 'amount'): number {
    if (!discount) return 0;
    return discountType === 'percent' ? (price * discount) / 100 : discount;
}

function PosTerminalContent({
    stores = [],
    selectedStore,
    store,
    categories = [],
    products,
    customers: initialCustomers = [],
    coverage: initialCoverage = null,
    lastOrder: initialLastOrder = null,
    filters,
}: PosTerminalProps) {
    const toast = useToast();

    const activeStore = selectedStore ?? store ?? stores[0] ?? null;
    const productList = unwrapRows(products);

    const [storeId, setStoreId] = useState<string>(
        filters?.store_id ? String(filters.store_id) : activeStore ? String(activeStore.id) : '',
    );
    const [categoryId, setCategoryId] = useState<string>(filters?.category_id ? String(filters.category_id) : '');
    const [search, setSearch] = useState(filters?.search ?? '');

    // Customers
    const [customers, setCustomers] = useState<PosCustomerOption[]>(initialCustomers);
    const [customerQuery, setCustomerQuery] = useState('');
    const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
        initialCustomers[0]?.id ? String(initialCustomers[0].id) : '',
    );
    const [customerModalOpen, setCustomerModalOpen] = useState(false);
    const [newCustomer, setNewCustomer] = useState({ f_name: '', l_name: '', email: '', phone: '' });
    const [creatingCustomer, setCreatingCustomer] = useState(false);

    // Cart
    const [cart, setCart] = useState<PosCartLine[]>([]);
    const [extraDiscount, setExtraDiscount] = useState('0');
    const [extraDiscountType, setExtraDiscountType] = useState<'amount' | 'percent'>('amount');

    // Quick-View Modal
    const [quickViewProduct, setQuickViewProduct] = useState<PosProductRow | null>(null);
    const [qvVariant, setQvVariant] = useState<string>('');
    const [qvFoodSelections, setQvFoodSelections] = useState<Record<string, string[]>>({});
    const [qvAddonQtys, setQvAddonQtys] = useState<Record<number, number>>({});
    const [qvQty, setQvQty] = useState('1');

    // Delivery / Coverage / Speed
    const [orderType, setOrderType] = useState<OrderTypeChoice>('take_away');
    const [speedTier, setSpeedTier] = useState<SpeedTierChoice>('standard');
    const [coverage, setCoverage] = useState<CoveragePayload | null>(initialCoverage);
    const [areaId, setAreaId] = useState('');
    const [zipCodeId, setZipCodeId] = useState('');
    const [distanceKm, setDistanceKm] = useState('2.5');
    const [addressForm, setAddressForm] = useState({
        contact_person_name: '',
        contact_person_number: '',
        address: '',
        house: '',
        floor: '',
    });

    // Payment & Quote
    const [paymentMethod, setPaymentMethod] = useState<PaymentChoice>('cash');
    const [paidAmount, setPaidAmount] = useState('');
    const [quote, setQuote] = useState<PosQuoteSummary | null>(null);
    const [quoting, setQuoting] = useState(false);
    const [placingOrder, setPlacingOrder] = useState(false);
    const [placedOrder, setPlacedOrder] = useState<{ id: number; display_id?: string | null; order_amount?: number } | null>(
        initialLastOrder,
    );

    const selectedCustomer = useMemo(
        () => customers.find((c) => String(c.id) === selectedCustomerId) ?? null,
        [customers, selectedCustomerId],
    );

    const visibleProducts = useMemo(() => {
        const q = search.trim().toLowerCase();
        return productList.filter((p) => {
            if (categoryId && String(p.category_id ?? '') !== categoryId) return false;
            if (q && !p.name.toLowerCase().includes(q)) return false;
            return true;
        });
    }, [productList, categoryId, search]);

    // Fetch coverage when store changes
    useEffect(() => {
        if (!storeId) return;
        let active = true;
        axios
            .get<CoveragePayload>('/admin/pos/delivery-coverage', { params: { store_id: storeId } })
            .then(({ data }) => {
                if (active) {
                    setCoverage(data);
                }
            })
            .catch(() => {
                // keep existing coverage prop if endpoint is unavailable
            });
        return () => {
            active = false;
        };
    }, [storeId]);

    // Local fallback calculation
    const localSummary: PosQuoteSummary = useMemo(() => {
        const subtotal = cart.reduce((acc, line) => {
            const addonSum = (line.addons ?? []).reduce((a, ad) => a + ad.price * ad.quantity, 0);
            return acc + line.unit_price * line.quantity + addonSum;
        }, 0);
        const itemDiscount = cart.reduce((acc, line) => acc + line.discount_per_unit * line.quantity, 0);
        const afterItem = Math.max(0, subtotal - itemDiscount);
        const rawExtra = Number(extraDiscount || 0);
        const extraDiscAmt =
            extraDiscountType === 'percent' ? (afterItem * Math.min(100, Math.max(0, rawExtra))) / 100 : Math.max(0, rawExtra);
        const deliveryBase = orderType === 'delivery' ? 3.5 : 0;
        const speedDelta = orderType === 'delivery' ? (speedTier === 'express' ? 2.5 : speedTier === 'slightly_delay' ? -1.0 : 0) : 0;
        const deliveryCharge = Math.max(0, deliveryBase + speedDelta);
        const total = Math.max(0, afterItem - extraDiscAmt + deliveryCharge);
        return {
            subtotal,
            item_discount: itemDiscount,
            extra_discount: extraDiscAmt,
            delivery_charge: deliveryCharge,
            delivery_type_charge: speedDelta,
            tax_amount: 0,
            total,
        };
    }, [cart, extraDiscount, extraDiscountType, orderType, speedTier]);

    // Live POST /admin/pos/quote
    useEffect(() => {
        if (cart.length === 0 || !storeId) {
            setQuote(null);
            return;
        }
        const timer = window.setTimeout(async () => {
            setQuoting(true);
            try {
                const { data } = await axios.post<PosQuoteSummary>('/admin/pos/quote', {
                    store_id: Number(storeId),
                    user_id: selectedCustomerId ? Number(selectedCustomerId) : undefined,
                    order_type: orderType,
                    delivery_type: speedTier,
                    area_id: areaId ? Number(areaId) : undefined,
                    zip_code_id: zipCodeId ? Number(zipCodeId) : undefined,
                    distance_km: orderType === 'delivery' ? Number(distanceKm || 0) : 0,
                    extra_discount: Number(extraDiscount || 0),
                    extra_discount_type: extraDiscountType,
                    items: cart.map((l) => ({
                        item_id: l.item_id,
                        quantity: l.quantity,
                        variant: l.variant,
                        unit_price: l.unit_price,
                        food_variations: l.food_variations,
                        addons: l.addons,
                    })),
                });
                setQuote(data);
            } catch {
                // fallback silently to localSummary
            } finally {
                setQuoting(false);
            }
        }, 250);
        return () => window.clearTimeout(timer);
    }, [cart, storeId, selectedCustomerId, orderType, speedTier, areaId, zipCodeId, distanceKm, extraDiscount, extraDiscountType]);

    const summary = quote ?? localSummary;

    const handleStoreSwitch = (nextStoreId: string) => {
        setStoreId(nextStoreId);
        setCart([]);
        setAreaId('');
        setZipCodeId('');
        router.get('/admin/pos', { store_id: nextStoreId || undefined }, { preserveState: true, replace: true });
    };

    const searchRemoteCustomers = async (q: string) => {
        setCustomerQuery(q);
        if (q.trim().length < 2) return;
        try {
            const { data } = await axios.get<PosCustomerOption[]>('/admin/pos/customers', { params: { q } });
            if (Array.isArray(data) && data.length > 0) {
                setCustomers(data);
            }
        } catch {
            // ignore search fallback
        }
    };

    const openQuickView = (product: PosProductRow) => {
        const matrixVars = parseJsonSafe<PosMatrixVariation[]>(product.variations, []);
        const foodVars = parseJsonSafe<PosFoodVariationGroup[]>(product.food_variations, []);
        setQuickViewProduct(product);
        setQvVariant(matrixVars[0]?.type ?? '');
        const initFood: Record<string, string[]> = {};
        foodVars.forEach((grp) => {
            if ((grp.required === 'on' || grp.required === true) && grp.values?.[0]) {
                initFood[grp.name] = [grp.values[0].label];
            } else {
                initFood[grp.name] = [];
            }
        });
        setQvFoodSelections(initFood);
        setQvAddonQtys({});
        setQvQty('1');
    };

    const addFromQuickView = (e: FormEvent) => {
        e.preventDefault();
        if (!quickViewProduct) return;
        const matrixVars = parseJsonSafe<PosMatrixVariation[]>(quickViewProduct.variations, []);
        const foodVars = parseJsonSafe<PosFoodVariationGroup[]>(quickViewProduct.food_variations, []);

        let basePrice = Number(quickViewProduct.price ?? 0);
        if (matrixVars.length > 0 && qvVariant) {
            const found = matrixVars.find((v) => v.type === qvVariant);
            if (found) basePrice = Number(found.price);
        }

        const selectedFoodPayload: Array<{ name: string; values: { label: string[] } }> = [];
        if (foodVars.length > 0) {
            for (const grp of foodVars) {
                const chosenLabels = qvFoodSelections[grp.name] ?? [];
                if ((grp.required === 'on' || grp.required === true) && chosenLabels.length === 0) {
                    toast.error('Selection required', `Please choose ${grp.name}.`);
                    return;
                }
                if (chosenLabels.length > 0) {
                    selectedFoodPayload.push({ name: grp.name, values: { label: chosenLabels } });
                    chosenLabels.forEach((lbl) => {
                        const opt = grp.values?.find((v) => v.label === lbl);
                        if (opt) basePrice += Number(opt.optionPrice ?? 0);
                    });
                }
            }
        }

        const addons = (quickViewProduct.addons_list ?? [])
            .filter((ad) => (qvAddonQtys[ad.id] ?? 0) > 0)
            .map((ad) => ({ id: ad.id, name: ad.name, price: ad.price, quantity: qvAddonQtys[ad.id] }));

        const qty = Math.max(1, Number(qvQty || 1));
        const discPerUnit = computeUnitDiscount(basePrice, quickViewProduct.discount, quickViewProduct.discount_type);

        const variantDesc =
            qvVariant ||
            selectedFoodPayload.map((g) => `${g.name}: ${g.values.label.join(', ')}`).join(' · ') ||
            null;

        setCart((prev) => [
            ...prev,
            {
                key: `${quickViewProduct.id}-${variantDesc ?? 'base'}-${Date.now()}`,
                item_id: quickViewProduct.id,
                name: quickViewProduct.name,
                image_full_url: quickViewProduct.image_full_url ?? quickViewProduct.image ?? null,
                unit_price: basePrice,
                discount_per_unit: discPerUnit,
                quantity: qty,
                variant: variantDesc,
                food_variations: selectedFoodPayload.length > 0 ? selectedFoodPayload : undefined,
                addons: addons.length > 0 ? addons : undefined,
            },
        ]);

        setQuickViewProduct(null);
    };

    const handleCreateCustomer = async (e: FormEvent) => {
        e.preventDefault();
        setCreatingCustomer(true);
        try {
            const { data } = await axios.post<{ customer?: PosCustomerOption }>('/admin/pos/customer-store', newCustomer);
            toast.success('Customer created');
            if (data.customer) {
                setCustomers((prev) => [data.customer!, ...prev]);
                setSelectedCustomerId(String(data.customer.id));
            } else {
                router.reload();
            }
            setCustomerModalOpen(false);
            setNewCustomer({ f_name: '', l_name: '', email: '', phone: '' });
        } catch (err) {
            toast.error('Create failed', extractAxiosError(err, 'Unable to create customer.'));
        } finally {
            setCreatingCustomer(false);
        }
    };

    const handleCheckout = async (e: FormEvent) => {
        e.preventDefault();
        if (!storeId) {
            toast.error('Store required', 'Select a store before placing a POS order.');
            return;
        }
        if (!selectedCustomerId) {
            toast.error('Customer required', 'Select or create a customer first.');
            return;
        }
        if (cart.length === 0) {
            toast.error('Cart is empty', 'Add at least one product to checkout.');
            return;
        }
        if (orderType === 'delivery' && coverage && coverage.coverage.length > 0) {
            if (coverage.type === 'area_wise' && !areaId) {
                toast.error('Area required', 'Select a Singapore delivery area to price delivery.');
                return;
            }
            if (coverage.type === 'zip_code_wise' && !zipCodeId) {
                toast.error('Postal/ZIP code required', 'Select a postal code to price delivery.');
                return;
            }
        }
        if (paymentMethod === 'wallet' && selectedCustomer && (selectedCustomer.wallet_balance ?? 0) < summary.total) {
            toast.error('Insufficient wallet balance', 'Customer wallet balance is lower than the order total.');
            return;
        }

        setPlacingOrder(true);
        try {
            const { data } = await axios.post<{ order?: { id: number; display_id?: string | null; order_amount?: number } }>(
                '/admin/pos/order',
                {
                    store_id: Number(storeId),
                    user_id: Number(selectedCustomerId),
                    type: paymentMethod,
                    payment_method: paymentMethod,
                    order_type: orderType,
                    delivery_type: orderType === 'delivery' ? speedTier : 'standard',
                    area_id: orderType === 'delivery' && areaId ? Number(areaId) : undefined,
                    zip_code_id: orderType === 'delivery' && zipCodeId ? Number(zipCodeId) : undefined,
                    distance_km: orderType === 'delivery' ? Number(distanceKm || 0) : 0,
                    address: orderType === 'delivery' ? addressForm : undefined,
                    extra_discount: Number(extraDiscount || 0),
                    extra_discount_type: extraDiscountType,
                    amount: Number(paidAmount || summary.total),
                    items: cart.map((l) => ({
                        item_id: l.item_id,
                        quantity: l.quantity,
                        variant: l.variant,
                        unit_price: l.unit_price,
                        food_variations: l.food_variations,
                        addons: l.addons,
                    })),
                },
            );
            toast.success('POS order placed');
            setCart([]);
            setPaidAmount('');
            if (data.order) {
                setPlacedOrder(data.order);
            } else {
                router.reload();
            }
        } catch (err) {
            toast.error('Checkout failed', extractAxiosError(err, 'Unable to place POS order.'));
        } finally {
            setPlacingOrder(false);
        }
    };

    const cashChange = paymentMethod === 'cash' && paidAmount ? Math.max(0, Number(paidAmount) - summary.total) : 0;

    return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* LEFT PANE: Store, Category, Item Picker */}
            <div className="lg:col-span-7 space-y-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                                Active Store
                            </label>
                            <div className="relative">
                                <StoreIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-teal-700" />
                                <select
                                    value={storeId}
                                    onChange={(e) => handleStoreSwitch(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs font-medium focus:border-teal-700 focus:outline-none"
                                >
                                    <option value="">Select a store...</option>
                                    {stores.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">
                                Search Products
                            </label>
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search item name or SKU..."
                                    className="w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 py-2 text-xs focus:border-teal-700 focus:outline-none"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Category Pills */}
                    {categories.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                                type="button"
                                onClick={() => setCategoryId('')}
                                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                    categoryId === ''
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                            >
                                All Categories
                            </button>
                            {categories.map((cat) => (
                                <button
                                    key={cat.id}
                                    type="button"
                                    onClick={() => setCategoryId(String(cat.id))}
                                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                                        categoryId === String(cat.id)
                                            ? 'bg-teal-700 text-white'
                                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                    }`}
                                >
                                    {cat.name}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Product Grid */}
                {visibleProducts.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center">
                        <Package className="mx-auto h-8 w-8 text-slate-400" />
                        <p className="mt-2 text-sm font-semibold text-slate-700">No products found</p>
                        <p className="text-xs text-slate-500">Select an active store or adjust category/search filters.</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                        {visibleProducts.map((p) => {
                            const discAmt = computeUnitDiscount(p.price, p.discount, p.discount_type);
                            const netPrice = Math.max(0, p.price - discAmt);
                            const outOfStock = typeof p.stock === 'number' && p.stock <= 0;

                            return (
                                <button
                                    key={p.id}
                                    type="button"
                                    disabled={outOfStock}
                                    onClick={() => openQuickView(p)}
                                    className="group rounded-xl border border-slate-200 bg-white p-2.5 text-left shadow-xs transition hover:border-teal-700 hover:shadow-sm disabled:opacity-50"
                                >
                                    <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-slate-100 mb-2">
                                        {p.image_full_url || p.image ? (
                                            <img
                                                src={p.image_full_url || p.image || ''}
                                                alt={p.name}
                                                className="h-full w-full object-cover transition group-hover:scale-105"
                                            />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                                                <Package className="h-7 w-7" />
                                            </div>
                                        )}
                                        {discAmt > 0 && (
                                            <span className="absolute top-1.5 left-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                                {p.discount_type === 'percent' ? `-${p.discount}%` : `-${formatCurrency(p.discount)}`}
                                            </span>
                                        )}
                                        {outOfStock && (
                                            <span className="absolute inset-0 flex items-center justify-center bg-slate-900/60 text-xs font-bold text-white">
                                                Out of Stock
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs font-semibold text-slate-900 line-clamp-2 min-h-[2rem]">{p.name}</p>
                                    <div className="mt-1 flex items-baseline justify-between gap-1">
                                        <span className="text-xs font-bold tabular-nums text-teal-700">
                                            {formatCurrency(netPrice)}
                                        </span>
                                        {discAmt > 0 && (
                                            <span className="text-[10px] tabular-nums text-slate-400 line-through">
                                                {formatCurrency(p.price)}
                                            </span>
                                        )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* RIGHT PANE: Customer, Delivery Coverage/Speed, Cart, Live Quote & Checkout */}
            <form onSubmit={handleCheckout} className="lg:col-span-5 space-y-4">
                {/* Customer Picker */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600">Customer</h3>
                        <button
                            type="button"
                            onClick={() => setCustomerModalOpen(true)}
                            className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                        >
                            <UserPlus className="h-3.5 w-3.5" />
                            Quick Create
                        </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                            type="search"
                            value={customerQuery}
                            onChange={(e) => void searchRemoteCustomers(e.target.value)}
                            placeholder="Search customer name/phone..."
                            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                        />
                        <select
                            value={selectedCustomerId}
                            onChange={(e) => setSelectedCustomerId(e.target.value)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-teal-700 focus:outline-none"
                        >
                            <option value="">Select customer...</option>
                            {customers.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.text ?? `${c.f_name ?? ''} ${c.l_name ?? ''} (${c.phone ?? 'No phone'})`}
                                </option>
                            ))}
                        </select>
                    </div>

                    {selectedCustomer && (
                        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                            <span className="text-slate-600">
                                Wallet:{' '}
                                <strong className="tabular-nums text-slate-900">
                                    {formatCurrency(selectedCustomer.wallet_balance ?? 0)}
                                </strong>
                            </span>
                            {selectedCustomer.pro_status && (
                                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                                    PRO MEMBER
                                </span>
                            )}
                        </div>
                    )}
                </div>

                {/* Order Type, Area/ZIP Coverage & Speed Selector */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => setOrderType('take_away')}
                            className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                                orderType === 'take_away'
                                    ? 'border-teal-700 bg-teal-700 text-white'
                                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            Take Away / Walk-in
                        </button>
                        <button
                            type="button"
                            onClick={() => setOrderType('delivery')}
                            className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                                orderType === 'delivery'
                                    ? 'border-teal-700 bg-teal-700 text-white'
                                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            Home Delivery
                        </button>
                    </div>

                    {orderType === 'delivery' && (
                        <div className="space-y-3 pt-1 border-t border-slate-100">
                            <div className="grid grid-cols-2 gap-2">
                                <input
                                    placeholder="Recipient Name"
                                    value={addressForm.contact_person_name}
                                    onChange={(e) => setAddressForm({ ...addressForm, contact_person_name: e.target.value })}
                                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                />
                                <input
                                    placeholder="Recipient Phone"
                                    value={addressForm.contact_person_number}
                                    onChange={(e) => setAddressForm({ ...addressForm, contact_person_number: e.target.value })}
                                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                                />
                            </div>
                            <input
                                placeholder="Street Address / Block & Unit"
                                value={addressForm.address}
                                onChange={(e) => setAddressForm({ ...addressForm, address: e.target.value })}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />

                            {/* Area / ZIP Coverage Picker */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {coverage?.type === 'area_wise' && (
                                    <div>
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1 flex items-center gap-1">
                                            <MapPin className="h-3 w-3 text-teal-700" />
                                            Singapore Area
                                        </label>
                                        <select
                                            value={areaId}
                                            onChange={(e) => setAreaId(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        >
                                            <option value="">Select area...</option>
                                            {coverage.coverage.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.name ?? item.area_name ?? `Area #${item.id}`}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                {coverage?.type === 'zip_code_wise' && (
                                    <div>
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1 flex items-center gap-1">
                                            <MapPin className="h-3 w-3 text-teal-700" />
                                            Postal / ZIP Code
                                        </label>
                                        <select
                                            value={zipCodeId}
                                            onChange={(e) => setZipCodeId(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        >
                                            <option value="">Select postal code...</option>
                                            {coverage.coverage.map((item) => (
                                                <option key={item.id} value={item.id}>
                                                    {item.code ?? item.zip_code ?? item.name ?? `ZIP #${item.id}`}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}

                                <div>
                                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                                        Distance (km)
                                    </label>
                                    <input
                                        type="number"
                                        step="0.1"
                                        min={0}
                                        value={distanceKm}
                                        onChange={(e) => setDistanceKm(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                                    />
                                </div>
                            </div>

                            {/* Speed Selector */}
                            <div>
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                                    Delivery Speed Tier
                                </label>
                                <div className="grid grid-cols-3 gap-1.5">
                                    {(
                                        [
                                            { key: 'standard', label: 'Standard', icon: <Clock className="h-3 w-3" /> },
                                            { key: 'express', label: 'Express', icon: <Zap className="h-3 w-3" /> },
                                            { key: 'slightly_delay', label: 'Slightly Delay', icon: <Clock className="h-3 w-3" /> },
                                        ] as const
                                    ).map((spd) => (
                                        <button
                                            key={spd.key}
                                            type="button"
                                            onClick={() => setSpeedTier(spd.key)}
                                            className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                                                speedTier === spd.key
                                                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                            }`}
                                        >
                                            {spd.icon}
                                            {spd.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Cart Lines */}
                <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                            <ShoppingCart className="h-3.5 w-3.5 text-teal-700" />
                            Cart ({cart.length})
                        </h3>
                        {cart.length > 0 && (
                            <button
                                type="button"
                                onClick={() => setCart([])}
                                className="text-xs font-medium text-rose-600 hover:underline"
                            >
                                Clear Cart
                            </button>
                        )}
                    </div>

                    {cart.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-400">Tap any product on the left to add it to POS.</p>
                    ) : (
                        <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                            {cart.map((line) => {
                                const addonsUnit = (line.addons ?? []).reduce((a, ad) => a + ad.price * ad.quantity, 0);
                                const lineTotal = (line.unit_price - line.discount_per_unit) * line.quantity + addonsUnit;
                                return (
                                    <div key={line.key} className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs">
                                        <div className="min-w-0 flex-1">
                                            <p className="font-semibold text-slate-900 truncate">{line.name}</p>
                                            {line.variant && <p className="text-[11px] text-slate-500 truncate">{line.variant}</p>}
                                            {line.addons && line.addons.length > 0 && (
                                                <p className="text-[11px] text-slate-400 truncate">
                                                    + {line.addons.map((a) => `${a.name}×${a.quantity}`).join(', ')}
                                                </p>
                                            )}
                                        </div>
                                        <div className="inline-flex items-center rounded-lg border border-slate-200">
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setCart((prev) =>
                                                        prev.map((c) =>
                                                            c.key === line.key ? { ...c, quantity: Math.max(1, c.quantity - 1) } : c,
                                                        ),
                                                    )
                                                }
                                                className="p-1 text-slate-600 hover:bg-slate-100"
                                            >
                                                <Minus className="h-3 w-3" />
                                            </button>
                                            <span className="px-2 font-semibold tabular-nums">{line.quantity}</span>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setCart((prev) =>
                                                        prev.map((c) => (c.key === line.key ? { ...c, quantity: c.quantity + 1 } : c)),
                                                    )
                                                }
                                                className="p-1 text-slate-600 hover:bg-slate-100"
                                            >
                                                <Plus className="h-3 w-3" />
                                            </button>
                                        </div>
                                        <span className="w-16 text-right font-semibold tabular-nums text-slate-900">
                                            {formatCurrency(lineTotal)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setCart((prev) => prev.filter((c) => c.key !== line.key))}
                                            className="text-rose-500 hover:text-rose-700"
                                        >
                                            <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* Extra Discount + Live Quote Summary */}
                    <div className="border-t border-slate-200 bg-slate-50 p-4 space-y-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-600">Extra Discount</span>
                            <div className="flex items-center gap-1.5">
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    value={extraDiscount}
                                    onChange={(e) => setExtraDiscount(e.target.value)}
                                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 text-right text-xs tabular-nums"
                                />
                                <select
                                    value={extraDiscountType}
                                    onChange={(e) => setExtraDiscountType(e.target.value as 'amount' | 'percent')}
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                                >
                                    <option value="amount">S$</option>
                                    <option value="percent">%</option>
                                </select>
                            </div>
                        </div>

                        <div className="space-y-1 border-t border-slate-200 pt-2">
                            <div className="flex items-center justify-between text-slate-600">
                                <span>Subtotal</span>
                                <span className="tabular-nums">{formatCurrency(summary.subtotal)}</span>
                            </div>
                            {summary.item_discount > 0 && (
                                <div className="flex justify-between text-emerald-700">
                                    <span>Item Discount</span>
                                    <span className="tabular-nums">-{formatCurrency(summary.item_discount)}</span>
                                </div>
                            )}
                            {summary.extra_discount > 0 && (
                                <div className="flex justify-between text-emerald-700">
                                    <span>Extra Discount</span>
                                    <span className="tabular-nums">-{formatCurrency(summary.extra_discount)}</span>
                                </div>
                            )}
                            {(summary.pro_discount ?? 0) > 0 && (
                                <div className="flex justify-between text-amber-700">
                                    <span>ProCustomer Savings</span>
                                    <span className="tabular-nums">-{formatCurrency(summary.pro_discount)}</span>
                                </div>
                            )}
                            {orderType === 'delivery' && (
                                <div className="flex justify-between text-slate-600">
                                    <span>Delivery ({speedTier.replace(/_/g, ' ')})</span>
                                    <span className="tabular-nums">{formatCurrency(summary.delivery_charge)}</span>
                                </div>
                            )}
                            {(summary.surge_amount ?? 0) > 0 && (
                                <div className="flex justify-between text-amber-700">
                                    <span>Surge</span>
                                    <span className="tabular-nums">+{formatCurrency(summary.surge_amount)}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-slate-600">
                                <span>Tax / GST</span>
                                <span className="tabular-nums">{formatCurrency(summary.tax_amount)}</span>
                            </div>
                            <div className="flex items-center justify-between border-t border-slate-300 pt-2 text-base font-bold text-slate-900">
                                <span className="flex items-center gap-1.5">
                                    Total
                                    {quoting && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />}
                                </span>
                                <span className="tabular-nums">{formatCurrency(summary.total)}</span>
                            </div>
                            {summary.eta_window && (
                                <p className="text-[11px] text-teal-700 font-medium text-right">
                                    Estimated Delivery: {summary.eta_window}
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                {/* Payment Method & Place Order */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                    <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        Payment Method
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                        {(
                            [
                                { key: 'cash', label: 'Cash', icon: <Banknote className="h-4 w-4" /> },
                                { key: 'card', label: 'Card', icon: <CreditCard className="h-4 w-4" /> },
                                { key: 'wallet', label: 'Wallet', icon: <Wallet className="h-4 w-4" /> },
                            ] as const
                        ).map((pm) => (
                            <button
                                key={pm.key}
                                type="button"
                                onClick={() => setPaymentMethod(pm.key)}
                                className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-xs font-semibold transition-colors ${
                                    paymentMethod === pm.key
                                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                            >
                                {pm.icon}
                                {pm.label}
                            </button>
                        ))}
                    </div>

                    {paymentMethod === 'cash' && (
                        <div className="grid grid-cols-2 gap-3 pt-1">
                            <FormField name="paid_amount" label="Tendered Cash (S$)">
                                <input
                                    id="paid_amount"
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={paidAmount}
                                    onChange={(e) => setPaidAmount(e.target.value)}
                                    placeholder={summary.total.toFixed(2)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
                                />
                            </FormField>
                            <div className="rounded-lg bg-slate-50 p-2.5 flex flex-col justify-center">
                                <span className="text-[10px] uppercase text-slate-500">Change Return</span>
                                <span className="text-sm font-bold tabular-nums text-slate-900">{formatCurrency(cashChange)}</span>
                            </div>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={placingOrder || cart.length === 0}
                        className="w-full rounded-xl bg-teal-700 py-3 text-sm font-bold text-white shadow-xs hover:bg-teal-800 disabled:opacity-50"
                    >
                        {placingOrder ? 'Placing Order...' : `Place POS Order · ${formatCurrency(summary.total)}`}
                    </button>
                </div>
            </form>

            {/* Quick-View Variant & Add-On Modal */}
            {quickViewProduct && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={addFromQuickView}
                        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto"
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-900">{quickViewProduct.name}</h3>
                                <p className="text-xs text-teal-700 font-semibold mt-0.5">
                                    Base Price: {formatCurrency(quickViewProduct.price)}
                                </p>
                            </div>
                            <button type="button" onClick={() => setQuickViewProduct(null)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        {parseJsonSafe<PosMatrixVariation[]>(quickViewProduct.variations, []).length > 0 && (
                            <FormField name="qv_variant" label="Select Variant" required>
                                <select
                                    id="qv_variant"
                                    value={qvVariant}
                                    onChange={(e) => setQvVariant(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                                >
                                    {parseJsonSafe<PosMatrixVariation[]>(quickViewProduct.variations, []).map((v) => (
                                        <option key={v.type} value={v.type}>
                                            {v.type} — {formatCurrency(v.price)}
                                            {typeof v.stock === 'number' ? ` (Stock: ${v.stock})` : ''}
                                        </option>
                                    ))}
                                </select>
                            </FormField>
                        )}

                        {parseJsonSafe<PosFoodVariationGroup[]>(quickViewProduct.food_variations, []).map((grp) => (
                            <div key={grp.name} className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-semibold text-slate-900">{grp.name}</span>
                                    {(grp.required === 'on' || grp.required === true) && (
                                        <span className="text-[10px] font-semibold text-rose-600">Required</span>
                                    )}
                                </div>
                                <div className="space-y-1">
                                    {(grp.values ?? []).map((opt) => {
                                        const current = qvFoodSelections[grp.name] ?? [];
                                        const checked = current.includes(opt.label);
                                        return (
                                            <label key={opt.label} className="flex items-center justify-between text-xs py-1 cursor-pointer">
                                                <span className="flex items-center gap-2">
                                                    <input
                                                        type={grp.type === 'single' ? 'radio' : 'checkbox'}
                                                        name={`food-var-${grp.name}`}
                                                        checked={checked}
                                                        onChange={() => {
                                                            if (grp.type === 'single') {
                                                                setQvFoodSelections({ ...qvFoodSelections, [grp.name]: [opt.label] });
                                                            } else {
                                                                const next = checked
                                                                    ? current.filter((x) => x !== opt.label)
                                                                    : [...current, opt.label];
                                                                setQvFoodSelections({ ...qvFoodSelections, [grp.name]: next });
                                                            }
                                                        }}
                                                        className="text-teal-700 focus:ring-teal-700"
                                                    />
                                                    {opt.label}
                                                </span>
                                                <span className="tabular-nums text-slate-500">
                                                    +{formatCurrency(opt.optionPrice)}
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}

                        {(quickViewProduct.addons_list?.length ?? 0) > 0 && (
                            <div className="space-y-1.5 rounded-lg border border-slate-200 p-3">
                                <span className="block text-xs font-semibold text-slate-900">Add-ons</span>
                                {quickViewProduct.addons_list!.map((ad) => (
                                    <div key={ad.id} className="flex items-center justify-between text-xs py-1">
                                        <span>
                                            {ad.name} (+{formatCurrency(ad.price)})
                                        </span>
                                        <input
                                            type="number"
                                            min={0}
                                            value={qvAddonQtys[ad.id] ?? 0}
                                            onChange={(e) =>
                                                setQvAddonQtys({ ...qvAddonQtys, [ad.id]: Math.max(0, Number(e.target.value || 0)) })
                                            }
                                            className="w-16 rounded border border-slate-300 px-2 py-1 text-center text-xs"
                                        />
                                    </div>
                                ))}
                            </div>
                        )}

                        <FormField name="qv_qty" label="Quantity" required>
                            <input
                                id="qv_qty"
                                type="number"
                                min={1}
                                value={qvQty}
                                onChange={(e) => setQvQty(e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                        </FormField>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setQuickViewProduct(null)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                                Add to Cart
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Quick Customer Create Modal */}
            {customerModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={handleCreateCustomer}
                        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">Quick Create POS Customer</h3>
                            <button type="button" onClick={() => setCustomerModalOpen(false)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <FormField name="f_name" label="First Name" required>
                                <input
                                    id="f_name"
                                    required
                                    value={newCustomer.f_name}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, f_name: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="l_name" label="Last Name" required>
                                <input
                                    id="l_name"
                                    required
                                    value={newCustomer.l_name}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, l_name: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="email" label="Email" required className="col-span-2">
                                <input
                                    id="email"
                                    type="email"
                                    required
                                    value={newCustomer.email}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="phone" label="Phone (Singapore)" className="col-span-2">
                                <input
                                    id="phone"
                                    value={newCustomer.phone}
                                    onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })}
                                    placeholder="+65..."
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                        </div>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setCustomerModalOpen(false)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={creatingCustomer}
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {creatingCustomer ? 'Saving...' : 'Create Customer'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Post-Order Receipt Modal */}
            {placedOrder && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xl space-y-4">
                        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                            <CheckCircle2 className="h-6 w-6" />
                        </div>
                        <div>
                            <h3 className="text-base font-bold text-slate-900">
                                Order #{placedOrder.display_id || placedOrder.id} Placed
                            </h3>
                            {typeof placedOrder.order_amount === 'number' && (
                                <p className="mt-1 text-sm font-semibold text-teal-700">
                                    Total: {formatCurrency(placedOrder.order_amount)}
                                </p>
                            )}
                        </div>
                        <div className="flex flex-col gap-2">
                            <a
                                href={`/admin/order/print-invoice/${placedOrder.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                            >
                                <Printer className="h-3.5 w-3.5" />
                                Print 80mm Receipt
                            </a>
                            <a
                                href={`/admin/order/generate-invoice/${placedOrder.id}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                                <FileText className="h-3.5 w-3.5" />
                                Download A4 Invoice
                            </a>
                            <button
                                type="button"
                                onClick={() => setPlacedOrder(null)}
                                className="rounded-lg px-4 py-2 text-xs font-medium text-slate-500 hover:bg-slate-100"
                            >
                                Start Next Order
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function Terminal(props: PosTerminalProps) {
    return (
        <AdminShell
            title="POS Terminal"
            subtitle="Split-pane counter checkout with live Singapore coverage & speed tier pricing."
            forceCollapseSidebar={true}
        >
            <Head title="POS Terminal" />
            <PosTerminalContent {...props} />
        </AdminShell>
    );
}
