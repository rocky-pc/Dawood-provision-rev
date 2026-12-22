import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    ArrowLeft,
    Clock,
    CreditCard,
    Edit3,
    FileText,
    History,
    ImagePlus,
    Lock,
    MapPin,
    Package,
    Printer,
    Receipt,
    Search,
    Store as StoreIcon,
    Trash2,
    Truck,
    User,
    X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { FormField } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';

interface DeliveryAddressData {
    contact_person_name?: string | null;
    contact_person_number?: string | null;
    address_type?: string | null;
    address?: string | null;
    floor?: string | null;
    road?: string | null;
    house?: string | null;
    latitude?: string | number | null;
    longitude?: string | number | null;
}

interface OrderDetailLine {
    id: number;
    item_id?: number | null;
    price: number;
    quantity: number;
    discount_on_item?: number;
    tax_amount?: number;
    total_add_on_price?: number;
    variant?: string | null;
    variation?: unknown;
    add_ons?: unknown;
    item_details?: unknown;
    is_free_item?: boolean;
    bogo_offer_id?: number | null;
    bundle_name?: string | null;
    prescription_offer_item_id?: number | null;
    item?: { id: number; name: string; image_full_url?: string | null } | null;
    campaign?: { id: number; title: string; image_full_url?: string | null } | null;
}

interface OrderEditLogEntry {
    id: number;
    log: string;
    edited_by?: string | null;
    created_at?: string | null;
}

interface PanelDeliveryManOption {
    id: number;
    f_name?: string | null;
    l_name?: string | null;
    name?: string | null;
    phone?: string | null;
    active: boolean;
    current_orders?: number;
    active_orders?: number;
    max_orders?: number;
    zone?: { id: number; name: string } | null;
    vehicle?: { id: number; type: string } | null;
}

interface EtaPayload {
    min?: number;
    max?: number;
    unit?: string;
    text?: string;
    overdue?: boolean;
    window?: string;
    from_at?: string;
    to_at?: string;
    stage?: string;
}

interface ProofImageEntry {
    img: string;
    url?: string;
}

interface OrderDetailRecord {
    id: number;
    display_id?: string | null;
    order_status: string;
    payment_status?: string | null;
    payment_method?: string | null;
    transaction_reference?: string | null;
    order_amount: number;
    delivery_charge?: number;
    delivery_type?: string | null;
    delivery_type_charge?: number;
    surge_amount?: number;
    total_tax_amount?: number;
    coupon_discount_amount?: number;
    store_discount_amount?: number;
    extra_discount_amount?: number;
    bogo_discount_amount?: number;
    bundle_discount_amount?: number;
    additional_charge?: number;
    extra_packaging_amount?: number;
    dm_tips?: number;
    adjusment?: number;
    order_type?: string | null;
    order_note?: string | null;
    delivery_instruction?: string | null;
    unavailable_item_note?: string | null;
    cancellation_reason?: string | null;
    cancellation_note?: string | null;
    canceled_by?: string | null;
    cutlery?: boolean;
    edited?: boolean;
    is_pos?: boolean;
    prescription_order?: boolean;
    repeat_type?: string | null;
    parent_order_id?: number | null;
    schedule_at?: string | null;
    created_at?: string | null;
    otp?: string | null;
    delivery_address?: DeliveryAddressData | string | null;
    order_proof?: Array<string | ProofImageEntry> | string | null;
    order_attachment?: unknown;
    customer?: {
        id: number;
        f_name?: string | null;
        l_name?: string | null;
        phone?: string | null;
        email?: string | null;
        order_count?: number;
    } | null;
    store?: {
        id: number;
        name: string;
        phone?: string | null;
        address?: string | null;
        self_delivery_system?: boolean;
        zone?: { id: number; name: string } | null;
    } | null;
    delivery_man?: PanelDeliveryManOption | null;
    zone?: { id: number; name: string } | null;
    module?: { id: number; module_name: string; module_type: string } | null;
    area?: { id: number; name: string } | null;
    zip_code?: { id: number; code: string } | null;
    details?: OrderDetailLine[];
    edit_logs?: OrderEditLogEntry[];
}

interface OrdersShowProps {
    order: OrderDetailRecord;
    deliveryMen?: PanelDeliveryManOption[];
    dmMaxOrders?: number;
    eta?: EtaPayload | null;
    etaWindow?: string | null;
    editLogs?: OrderEditLogEntry[];
    prescriptionFiles?: string[];
    repeatLocked?: boolean;
    allowedTransitions?: string[];
}

const DEFAULT_STATUS_OPTIONS = [
    'pending',
    'confirmed',
    'accepted',
    'processing',
    'handover',
    'picked_up',
    'delivered',
    'canceled',
    'failed',
];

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

function parseAddons(raw: unknown): Array<{ name?: string; price?: number; quantity?: number }> {
    const arr = parseJsonSafe<unknown[]>(raw as unknown[] | string, []);
    return Array.isArray(arr) ? (arr as Array<{ name?: string; price?: number; quantity?: number }>) : [];
}

function resolveProofs(raw: OrderDetailRecord['order_proof']): ProofImageEntry[] {
    const parsed = parseJsonSafe<Array<string | ProofImageEntry>>(raw, []);
    if (!Array.isArray(parsed)) return [];
    return parsed
        .map((entry) => {
            if (typeof entry === 'string') {
                return { img: entry, url: entry.startsWith('http') ? entry : `/storage/order/${entry}` };
            }
            return {
                img: entry.img,
                url: entry.url ?? (entry.img.startsWith('http') ? entry.img : `/storage/order/${entry.img}`),
            };
        })
        .filter((e) => Boolean(e.img));
}

function OrdersShowContent({
    order,
    deliveryMen = [],
    dmMaxOrders = 5,
    eta,
    etaWindow,
    editLogs: propEditLogs,
    prescriptionFiles = [],
    repeatLocked = false,
    allowedTransitions,
}: OrdersShowProps) {
    const toast = useToast();

    const statusOptions = allowedTransitions && allowedTransitions.length > 0 ? allowedTransitions : DEFAULT_STATUS_OPTIONS;
    const [nextStatus, setNextStatus] = useState(order.order_status);
    const [processingTime, setProcessingTime] = useState('15');
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);

    // Deliveryman Modal
    const [dmModalOpen, setDmModalOpen] = useState(false);
    const [dmSearch, setDmSearch] = useState('');
    const [assigningDmId, setAssigningDmId] = useState<number | null>(null);

    // Shipping Address Modal
    const parsedAddr = useMemo(
        () => parseJsonSafe<DeliveryAddressData>(order.delivery_address, {}),
        [order.delivery_address],
    );
    const [addressModalOpen, setAddressModalOpen] = useState(false);
    const [addrForm, setAddrForm] = useState<DeliveryAddressData>({
        contact_person_name: parsedAddr.contact_person_name ?? '',
        contact_person_number: parsedAddr.contact_person_number ?? '',
        address_type: parsedAddr.address_type ?? 'home',
        address: parsedAddr.address ?? '',
        floor: parsedAddr.floor ?? '',
        road: parsedAddr.road ?? '',
        house: parsedAddr.house ?? '',
        latitude: parsedAddr.latitude ?? '',
        longitude: parsedAddr.longitude ?? '',
    });
    const [savingAddr, setSavingAddr] = useState(false);

    // Payment Ref Modal
    const [refModalOpen, setRefModalOpen] = useState(false);
    const [txRef, setTxRef] = useState(order.transaction_reference ?? '');
    const [savingRef, setSavingRef] = useState(false);
    const [codModalOpen, setCodModalOpen] = useState(false);

    // Delivery Proof Upload
    const [proofFiles, setProofFiles] = useState<File[]>([]);
    const [uploadingProof, setUploadingProof] = useState(false);
    const proofs = useMemo(() => resolveProofs(order.order_proof), [order.order_proof]);

    const logs = propEditLogs ?? order.edit_logs ?? [];
    const lines = order.details ?? [];

    const filteredDms = useMemo(() => {
        const q = dmSearch.trim().toLowerCase();
        if (!q) return deliveryMen;
        return deliveryMen.filter((dm) => {
            const fullName = (dm.name ?? `${dm.f_name ?? ''} ${dm.l_name ?? ''}`).toLowerCase();
            return fullName.includes(q) || (dm.phone ?? '').toLowerCase().includes(q);
        });
    }, [deliveryMen, dmSearch]);

    const itemSubtotal = lines.reduce((acc, l) => acc + Number(l.price) * Number(l.quantity) + Number(l.total_add_on_price ?? 0), 0);

    const submitStatusChange = async (targetStatus: string, reason?: string) => {
        setUpdatingStatus(true);
        try {
            await axios.post('/admin/order/status', {
                id: order.id,
                order_status: targetStatus,
                reason,
                processing_time: targetStatus === 'processing' ? Number(processingTime || 0) : undefined,
            });
            toast.success('Order status updated', `Order #${order.display_id || order.id} moved to ${targetStatus}.`);
            router.reload();
        } catch (err) {
            toast.error('Status update failed', extractAxiosError(err, 'Unable to update order status.'));
        } finally {
            setUpdatingStatus(false);
        }
    };

    const handleStatusFormSubmit = (e: FormEvent) => {
        e.preventDefault();
        if (nextStatus === 'canceled') {
            setCancelConfirmOpen(true);
            return;
        }
        void submitStatusChange(nextStatus);
    };

    const handleAssignDm = async (dmId: number) => {
        setAssigningDmId(dmId);
        try {
            await axios.get(`/admin/order/add-delivery-man/${order.id}/${dmId}`);
            toast.success(dmId === 0 ? 'Deliveryman unassigned' : 'Deliveryman assigned');
            setDmModalOpen(false);
            router.reload();
        } catch (err) {
            toast.error('Assignment failed', extractAxiosError(err, 'Unable to assign deliveryman.'));
        } finally {
            setAssigningDmId(null);
        }
    };

    const submitAddress = async (e: FormEvent) => {
        e.preventDefault();
        setSavingAddr(true);
        try {
            await axios.post(`/admin/order/update-shipping/${order.id}`, addrForm);
            toast.success('Shipping address updated');
            setAddressModalOpen(false);
            router.reload();
        } catch (err) {
            toast.error('Address update failed', extractAxiosError(err, 'Unable to update delivery address.'));
        } finally {
            setSavingAddr(false);
        }
    };

    const submitPaymentRef = async (e: FormEvent) => {
        e.preventDefault();
        setSavingRef(true);
        try {
            await axios.post(`/admin/order/add-payment-ref-code/${order.id}`, {
                transaction_reference: txRef.trim(),
            });
            toast.success('Payment reference updated');
            setRefModalOpen(false);
            router.reload();
        } catch (err) {
            toast.error('Update failed', extractAxiosError(err, 'Unable to save payment reference.'));
        } finally {
            setSavingRef(false);
        }
    };

    const uploadProof = async (e: FormEvent) => {
        e.preventDefault();
        if (proofFiles.length === 0) {
            toast.warning('Select image(s)', 'Choose up to 5 delivery proof photos.');
            return;
        }
        const fd = new FormData();
        proofFiles.forEach((f) => fd.append('order_proof[]', f));
        setUploadingProof(true);
        try {
            await axios.post(`/admin/order/add-order-proof/${order.id}`, fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('Delivery proof uploaded');
            setProofFiles([]);
            router.reload();
        } catch (err) {
            toast.error('Upload failed', extractAxiosError(err, 'Unable to upload proof images.'));
        } finally {
            setUploadingProof(false);
        }
    };

    const removeProof = async (img: string) => {
        try {
            await axios.get('/admin/order/remove-proof-image', { params: { id: order.id, name: img } });
            toast.success('Proof image removed');
            router.reload();
        } catch (err) {
            toast.error('Delete failed', extractAxiosError(err, 'Unable to remove proof image.'));
        }
    };

    return (
        <div className="space-y-5">
            {/* Repeat Lock Alert */}
            {repeatLocked && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-amber-900">
                        <Lock className="h-4 w-4 shrink-0 text-amber-700" />
                        <span className="text-xs font-medium">
                            Sequential Repeat Lock active: this occurrence cannot advance until the preceding repeat order completes.
                        </span>
                    </div>
                    {order.parent_order_id && (
                        <Link
                            href={`/admin/order/repeat/${order.parent_order_id}`}
                            className="rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
                        >
                            View Repeat Series
                        </Link>
                    )}
                </div>
            )}

            {/* Top Summary Strip */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={order.order_status} />
                    <StatusBadge status={order.payment_status ?? 'unpaid'} />
                    {order.order_type && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                            {order.order_type.replace(/_/g, ' ')}
                        </span>
                    )}
                    {order.delivery_type && (
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium capitalize text-teal-800">
                            {order.delivery_type.replace(/_/g, ' ')}
                        </span>
                    )}
                    {(eta || etaWindow) && (
                        <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                eta?.overdue
                                    ? 'bg-rose-50 text-rose-800 ring-1 ring-inset ring-rose-600/20'
                                    : 'bg-sky-50 text-sky-800 ring-1 ring-inset ring-sky-600/20'
                            }`}
                        >
                            <Clock className="h-3.5 w-3.5" />
                            ETA: {etaWindow || eta?.window || eta?.text}
                            {eta?.overdue ? ' (Overdue)' : ''}
                        </span>
                    )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span>Placed: {formatDateTime(order.created_at)}</span>
                    {order.schedule_at && <span>· Scheduled: {formatDateTime(order.schedule_at)}</span>}
                    {order.otp && (
                        <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white">
                            OTP: {order.otp}
                        </span>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Main Left 2 Columns */}
                <div className="lg:col-span-2 space-y-5">
                    {/* Items Table */}
                    <div className="rounded-xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <Package className="h-4 w-4 text-teal-700" />
                                Order Items ({lines.length})
                            </h3>
                            {!repeatLocked && !['delivered', 'canceled', 'refunded'].includes(order.order_status) && (
                                <Link
                                    href={`/admin/order/edit/${order.id}`}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 px-3 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                                >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    Edit Order Cart
                                </Link>
                            )}
                        </div>

                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-slate-200 text-sm">
                                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                                    <tr>
                                        <th className="px-4 py-3 text-left">Item</th>
                                        <th className="px-4 py-3 text-right">Unit Price</th>
                                        <th className="px-4 py-3 text-center">Qty</th>
                                        <th className="px-4 py-3 text-right">Discount / Tax</th>
                                        <th className="px-4 py-3 text-right">Line Total</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {lines.map((line) => {
                                        const itemInfo = parseJsonSafe<{ name?: string; image_full_url?: string }>(
                                            line.item_details as string | { name?: string },
                                            {},
                                        );
                                        const title = line.item?.name ?? line.campaign?.title ?? itemInfo.name ?? `Item #${line.item_id ?? line.id}`;
                                        const imgUrl = line.item?.image_full_url ?? line.campaign?.image_full_url ?? itemInfo.image_full_url;
                                        const addons = parseAddons(line.add_ons);
                                        const lineGross = Number(line.price) * Number(line.quantity) + Number(line.total_add_on_price ?? 0);
                                        const lineNet = lineGross - Number(line.discount_on_item ?? 0) + Number(line.tax_amount ?? 0);

                                        return (
                                            <tr key={line.id}>
                                                <td className="px-4 py-3">
                                                    <div className="flex items-start gap-3">
                                                        {imgUrl ? (
                                                            <img
                                                                src={imgUrl}
                                                                alt={title}
                                                                className="h-10 w-10 rounded-lg object-cover border border-slate-200 shrink-0"
                                                            />
                                                        ) : (
                                                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-500">
                                                                <Package className="h-4 w-4" />
                                                            </div>
                                                        )}
                                                        <div>
                                                            <p className="font-semibold text-slate-900">{title}</p>
                                                            {line.variant && (
                                                                <p className="text-xs text-slate-500">Variant: {line.variant}</p>
                                                            )}
                                                            {addons.length > 0 && (
                                                                <p className="text-xs text-slate-500">
                                                                    Add-ons:{' '}
                                                                    {addons
                                                                        .map((a) => `${a.name ?? 'Addon'} ×${a.quantity ?? 1}`)
                                                                        .join(', ')}
                                                                </p>
                                                            )}
                                                            <div className="mt-1 flex flex-wrap gap-1">
                                                                {line.is_free_item && (
                                                                    <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                                                        BOGO Free
                                                                    </span>
                                                                )}
                                                                {line.bundle_name && (
                                                                    <span className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700">
                                                                        Bundle: {line.bundle_name}
                                                                    </span>
                                                                )}
                                                                {line.prescription_offer_item_id && (
                                                                    <span className="rounded bg-cyan-50 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-800">
                                                                        Rx Offer
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums text-slate-700">
                                                    {formatCurrency(line.price)}
                                                </td>
                                                <td className="px-4 py-3 text-center tabular-nums font-semibold">{line.quantity}</td>
                                                <td className="px-4 py-3 text-right text-xs tabular-nums text-slate-500">
                                                    <div>-{formatCurrency(line.discount_on_item ?? 0)}</div>
                                                    <div>+{formatCurrency(line.tax_amount ?? 0)} tax</div>
                                                </td>
                                                <td className="px-4 py-3 text-right tabular-nums font-semibold text-slate-900">
                                                    {formatCurrency(lineNet)}
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>

                        {/* Financial Breakdown */}
                        <div className="border-t border-slate-200 bg-slate-50/70 p-5">
                            <div className="ml-auto max-w-sm space-y-1.5 text-xs">
                                <div className="flex justify-between text-slate-600">
                                    <span>Items & Add-ons Subtotal</span>
                                    <span className="tabular-nums font-medium">{formatCurrency(itemSubtotal)}</span>
                                </div>
                                {(order.store_discount_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>Store / Item Discount</span>
                                        <span className="tabular-nums">-{formatCurrency(order.store_discount_amount)}</span>
                                    </div>
                                )}
                                {(order.coupon_discount_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>Coupon Discount</span>
                                        <span className="tabular-nums">-{formatCurrency(order.coupon_discount_amount)}</span>
                                    </div>
                                )}
                                {(order.bogo_discount_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>BOGO Discount</span>
                                        <span className="tabular-nums">-{formatCurrency(order.bogo_discount_amount)}</span>
                                    </div>
                                )}
                                {(order.bundle_discount_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>Bundle Discount</span>
                                        <span className="tabular-nums">-{formatCurrency(order.bundle_discount_amount)}</span>
                                    </div>
                                )}
                                {(order.extra_discount_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-emerald-700">
                                        <span>Extra / POS Discount</span>
                                        <span className="tabular-nums">-{formatCurrency(order.extra_discount_amount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between text-slate-600">
                                    <span>Delivery Charge</span>
                                    <span className="tabular-nums">{formatCurrency(order.delivery_charge ?? 0)}</span>
                                </div>
                                {(order.surge_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-amber-700">
                                        <span>Surge Fee</span>
                                        <span className="tabular-nums">+{formatCurrency(order.surge_amount)}</span>
                                    </div>
                                )}
                                {(order.additional_charge ?? 0) > 0 && (
                                    <div className="flex justify-between text-slate-600">
                                        <span>Platform Additional Charge</span>
                                        <span className="tabular-nums">{formatCurrency(order.additional_charge)}</span>
                                    </div>
                                )}
                                {(order.extra_packaging_amount ?? 0) > 0 && (
                                    <div className="flex justify-between text-slate-600">
                                        <span>Packaging Fee</span>
                                        <span className="tabular-nums">{formatCurrency(order.extra_packaging_amount)}</span>
                                    </div>
                                )}
                                {(order.dm_tips ?? 0) > 0 && (
                                    <div className="flex justify-between text-slate-600">
                                        <span>Deliveryman Tips</span>
                                        <span className="tabular-nums">{formatCurrency(order.dm_tips)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between text-slate-600">
                                    <span>Tax / VAT</span>
                                    <span className="tabular-nums">{formatCurrency(order.total_tax_amount ?? 0)}</span>
                                </div>
                                {(order.adjusment ?? 0) !== 0 && (
                                    <div className="flex justify-between text-slate-600">
                                        <span>Adjustment</span>
                                        <span className="tabular-nums">{formatCurrency(order.adjusment)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between border-t border-slate-300 pt-2 text-sm font-bold text-slate-900">
                                    <span>Grand Total</span>
                                    <span className="tabular-nums">{formatCurrency(order.order_amount)}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Prescription Attachments */}
                    {prescriptionFiles.length > 0 && (
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                            <h3 className="text-sm font-semibold text-slate-900 mb-3">Prescription Attachments</h3>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {prescriptionFiles.map((url, idx) => (
                                    <a
                                        key={idx}
                                        href={url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="block rounded-lg border border-slate-200 overflow-hidden hover:border-teal-600"
                                    >
                                        <img src={url} alt={`Rx ${idx + 1}`} className="h-28 w-full object-cover" />
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Delivery Proof Upload */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <ImagePlus className="h-4 w-4 text-teal-700" />
                                Delivery Proof ({proofs.length}/5)
                            </h3>
                        </div>

                        {proofs.length > 0 && (
                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                                {proofs.map((p) => (
                                    <div key={p.img} className="relative rounded-lg border border-slate-200 overflow-hidden group">
                                        <a href={p.url} target="_blank" rel="noreferrer">
                                            <img src={p.url} alt="Delivery proof" className="h-24 w-full object-cover" />
                                        </a>
                                        {proofs.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => void removeProof(p.img)}
                                                title="Remove proof"
                                                className="absolute top-1.5 right-1.5 rounded-full bg-rose-600 p-1 text-white opacity-90 hover:bg-rose-700"
                                            >
                                                <Trash2 className="h-3 w-3" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        )}

                        <form onSubmit={uploadProof} className="flex flex-wrap items-center gap-3">
                            <input
                                type="file"
                                multiple
                                accept="image/*"
                                onChange={(e) => setProofFiles(Array.from(e.target.files ?? []))}
                                className="text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-slate-700 hover:file:bg-slate-200"
                            />
                            <button
                                type="submit"
                                disabled={uploadingProof || proofFiles.length === 0}
                                className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                            >
                                {uploadingProof ? 'Uploading...' : 'Upload Proof'}
                            </button>
                        </form>
                    </div>

                    {/* OrderEditLog Timeline */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
                            <History className="h-4 w-4 text-teal-700" />
                            Order Edit Log Timeline ({logs.length})
                        </h3>
                        {logs.length === 0 ? (
                            <p className="text-xs text-slate-500">No cart edits have been logged for this order.</p>
                        ) : (
                            <ol className="relative border-l border-slate-200 ml-2 space-y-4">
                                {logs.map((entry) => (
                                    <li key={entry.id} className="ml-4">
                                        <span className="absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white bg-teal-700" />
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                            <span className="font-semibold text-slate-800">
                                                Edited by {entry.edited_by ?? 'Admin'}
                                            </span>
                                            <span className="text-slate-400">{formatDateTime(entry.created_at)}</span>
                                        </div>
                                        <p className="mt-1 text-xs text-slate-600 whitespace-pre-line">{entry.log}</p>
                                    </li>
                                ))}
                            </ol>
                        )}
                    </div>
                </div>

                {/* Right Column: Actions, DM, Shipping, Payment, Customer, Store */}
                <div className="space-y-5">
                    {/* Status Transition Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900">Order Setup & Status</h3>
                        <form onSubmit={handleStatusFormSubmit} className="space-y-3">
                            <FormField name="order_status" label="Order Status">
                                <select
                                    id="order_status"
                                    value={nextStatus}
                                    disabled={repeatLocked || updatingStatus}
                                    onChange={(e) => setNextStatus(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm capitalize focus:border-teal-700 focus:outline-none"
                                >
                                    {statusOptions.map((st) => (
                                        <option key={st} value={st}>
                                            {st.replace(/_/g, ' ')}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            {nextStatus === 'processing' && order.module?.module_type === 'food' && (
                                <FormField name="processing_time" label="Preparation Time (mins)">
                                    <input
                                        id="processing_time"
                                        type="number"
                                        min={1}
                                        value={processingTime}
                                        onChange={(e) => setProcessingTime(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    />
                                </FormField>
                            )}

                            <button
                                type="submit"
                                disabled={repeatLocked || updatingStatus || nextStatus === order.order_status}
                                className="w-full rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {updatingStatus ? 'Updating...' : 'Update Status'}
                            </button>
                        </form>

                        {(order.cancellation_reason || order.cancellation_note) && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                                <p className="font-semibold">
                                    Canceled {order.canceled_by ? `by ${order.canceled_by}` : ''}
                                </p>
                                {order.cancellation_reason && <p className="mt-0.5">Reason: {order.cancellation_reason}</p>}
                                {order.cancellation_note && <p className="mt-0.5">Note: {order.cancellation_note}</p>}
                            </div>
                        )}
                    </div>

                    {/* Panel Deliveryman Card */}
                    {order.order_type !== 'take_away' && (
                        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                            <div className="flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                    <Truck className="h-4 w-4 text-teal-700" />
                                    Deliveryman
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setDmModalOpen(true)}
                                    className="text-xs font-semibold text-teal-700 hover:underline"
                                >
                                    {order.delivery_man ? 'Reassign' : 'Assign'}
                                </button>
                            </div>

                            {order.delivery_man ? (
                                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3 space-y-1.5 text-xs">
                                    <div className="flex items-center justify-between">
                                        <Link
                                            href={`/admin/users/delivery-man/preview/${order.delivery_man.id}`}
                                            className="font-semibold text-slate-900 hover:text-teal-700"
                                        >
                                            {order.delivery_man.f_name} {order.delivery_man.l_name ?? ''}
                                        </Link>
                                        <StatusBadge status={order.delivery_man.active ? 'online' : 'offline'} />
                                    </div>
                                    <p className="text-slate-600">{order.delivery_man.phone ?? '—'}</p>
                                    <p className="text-slate-500">
                                        Active orders:{' '}
                                        <strong className="tabular-nums">
                                            {order.delivery_man.active_orders ?? order.delivery_man.current_orders ?? 0}/
                                            {order.delivery_man.max_orders ?? dmMaxOrders}
                                        </strong>
                                    </p>
                                </div>
                            ) : (
                                <p className="text-xs text-slate-500">No deliveryman assigned yet.</p>
                            )}
                        </div>
                    )}

                    {/* Payment & Reference Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <CreditCard className="h-4 w-4 text-teal-700" />
                                Payment Info
                            </h3>
                            <button
                                type="button"
                                onClick={() => setRefModalOpen(true)}
                                className="text-xs font-semibold text-teal-700 hover:underline"
                            >
                                Edit Ref
                            </button>
                        </div>
                        <div className="space-y-1.5 text-xs">
                            <div className="flex justify-between">
                                <span className="text-slate-500">Method</span>
                                <span className="font-medium capitalize text-slate-900">
                                    {(order.payment_method ?? '—').replace(/_/g, ' ')}
                                </span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Status</span>
                                <StatusBadge status={order.payment_status ?? 'unpaid'} />
                            </div>
                            <div className="flex justify-between">
                                <span className="text-slate-500">Ref Code</span>
                                <span className="font-mono text-slate-900">{order.transaction_reference || '—'}</span>
                            </div>
                        </div>

                        {order.payment_method !== 'cash_on_delivery' && order.payment_status !== 'paid' && (
                            <button
                                type="button"
                                onClick={() => setCodModalOpen(true)}
                                className="w-full rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                            >
                                Switch to Cash on Delivery
                            </button>
                        )}
                    </div>

                    {/* Shipping Address Card */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <MapPin className="h-4 w-4 text-teal-700" />
                                Delivery Address
                            </h3>
                            <button
                                type="button"
                                onClick={() => setAddressModalOpen(true)}
                                className="text-xs font-semibold text-teal-700 hover:underline"
                            >
                                Edit
                            </button>
                        </div>
                        <div className="space-y-1 text-xs text-slate-600">
                            <p className="font-semibold text-slate-900">{parsedAddr.contact_person_name || '—'}</p>
                            <p>{parsedAddr.contact_person_number || '—'}</p>
                            <p>{parsedAddr.address || 'No street address'}</p>
                            {(parsedAddr.house || parsedAddr.road || parsedAddr.floor) && (
                                <p className="text-slate-500">
                                    {[
                                        parsedAddr.house ? `Blk/House ${parsedAddr.house}` : null,
                                        parsedAddr.road ? `Road ${parsedAddr.road}` : null,
                                        parsedAddr.floor ? `Unit/Floor ${parsedAddr.floor}` : null,
                                    ]
                                        .filter(Boolean)
                                        .join(' · ')}
                                </p>
                            )}
                            {(order.area || order.zip_code) && (
                                <p className="text-teal-700 font-medium">
                                    {order.area?.name ? `Area: ${order.area.name}` : ''}
                                    {order.area && order.zip_code ? ' · ' : ''}
                                    {order.zip_code?.code ? `ZIP: ${order.zip_code.code}` : ''}
                                </p>
                            )}
                            {order.delivery_instruction && (
                                <p className="mt-1 rounded bg-slate-50 p-2 text-[11px] text-slate-600">
                                    Instruction: {order.delivery_instruction}
                                </p>
                            )}
                            {order.order_note && (
                                <p className="mt-1 rounded bg-amber-50 p-2 text-[11px] text-amber-900">
                                    Customer Note: {order.order_note}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Customer & Store Info */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-4 text-xs">
                        <div>
                            <h4 className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                                <User className="h-3.5 w-3.5 text-teal-700" />
                                Customer
                            </h4>
                            {order.customer ? (
                                <div className="space-y-0.5 text-slate-600">
                                    <Link
                                        href={`/admin/users/customer/view/${order.customer.id}`}
                                        className="font-semibold text-teal-700 hover:underline"
                                    >
                                        {order.customer.f_name} {order.customer.l_name ?? ''}
                                    </Link>
                                    <p>{order.customer.phone ?? '—'}</p>
                                    <p>{order.customer.email ?? '—'}</p>
                                </div>
                            ) : (
                                <p className="text-slate-400">Guest customer</p>
                            )}
                        </div>

                        <div className="border-t border-slate-100 pt-3">
                            <h4 className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1.5">
                                <StoreIcon className="h-3.5 w-3.5 text-teal-700" />
                                Store
                            </h4>
                            {order.store ? (
                                <div className="space-y-0.5 text-slate-600">
                                    <Link
                                        href={`/admin/store/view/${order.store.id}`}
                                        className="font-semibold text-teal-700 hover:underline"
                                    >
                                        {order.store.name}
                                    </Link>
                                    <p>{order.store.phone ?? '—'}</p>
                                    <p>{order.store.address ?? '—'}</p>
                                </div>
                            ) : (
                                <p className="text-slate-400">—</p>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Cancel Order Reason Modal */}
            <ConfirmModal
                open={cancelConfirmOpen}
                onOpenChange={setCancelConfirmOpen}
                title="Cancel Order"
                description={`Cancel Order #${order.display_id || order.id}? Please provide the cancellation reason for audit logging.`}
                confirmLabel="Cancel Order"
                tone="danger"
                requireReason
                reasonLabel="Cancellation Reason"
                onConfirm={async (reason) => {
                    await submitStatusChange('canceled', reason);
                }}
            />

            {/* Switch to COD Modal */}
            <ConfirmModal
                open={codModalOpen}
                onOpenChange={setCodModalOpen}
                title="Switch Payment to Cash on Delivery"
                description={`Convert Order #${order.display_id || order.id} to Cash on Delivery and reset status to pending if applicable?`}
                confirmLabel="Switch to COD"
                tone="warning"
                onConfirm={async () => {
                    try {
                        await axios.post(`/admin/order/switch-to-cod/${order.id}`);
                        toast.success('Order switched to Cash on Delivery');
                        router.reload();
                    } catch (err) {
                        toast.error('Switch failed', extractAxiosError(err, 'Unable to switch to COD.'));
                    }
                }}
            />

            {/* Assign Panel Deliveryman Modal */}
            {dmModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden">
                        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                            <div>
                                <h3 className="text-sm font-semibold text-slate-900">Assign Panel Deliveryman</h3>
                                <p className="text-xs text-slate-500">Select an available rider within zone and order cap.</p>
                            </div>
                            <button type="button" onClick={() => setDmModalOpen(false)} className="text-slate-400 hover:text-slate-600">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="p-4 space-y-3">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                                <input
                                    type="search"
                                    value={dmSearch}
                                    onChange={(e) => setDmSearch(e.target.value)}
                                    placeholder="Search deliveryman by name or phone..."
                                    className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-xs focus:border-teal-700 focus:outline-none"
                                />
                            </div>

                            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                                {filteredDms.length === 0 ? (
                                    <p className="py-6 text-center text-xs text-slate-500">No eligible panel deliverymen found.</p>
                                ) : (
                                    filteredDms.map((dm) => {
                                        const activeOrders = dm.active_orders ?? dm.current_orders ?? 0;
                                        const cap = dm.max_orders ?? dmMaxOrders;
                                        const atCap = activeOrders >= cap;
                                        const isAssigned = order.delivery_man?.id === dm.id;
                                        return (
                                            <div key={dm.id} className="flex items-center justify-between gap-3 py-3">
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <p className="text-xs font-semibold text-slate-900 truncate">
                                                            {dm.name ?? `${dm.f_name ?? ''} ${dm.l_name ?? ''}`}
                                                        </p>
                                                        <StatusBadge status={dm.active ? 'online' : 'offline'} />
                                                    </div>
                                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                                        {dm.phone ?? '—'} · Active: <strong className="tabular-nums">{activeOrders}/{cap}</strong>
                                                        {dm.vehicle?.type ? ` · ${dm.vehicle.type}` : ''}
                                                    </p>
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={assigningDmId === dm.id || (atCap && !isAssigned)}
                                                    onClick={() => void handleAssignDm(isAssigned ? 0 : dm.id)}
                                                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                                        isAssigned
                                                            ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                                            : atCap
                                                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                                              : 'bg-teal-700 text-white hover:bg-teal-800'
                                                    }`}
                                                >
                                                    {assigningDmId === dm.id ? 'Saving...' : isAssigned ? 'Unassign' : atCap ? 'At Cap' : 'Assign'}
                                                </button>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* Edit Shipping Address Modal */}
            {addressModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={submitAddress}
                        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900">Edit Delivery Address</h3>
                            <button type="button" onClick={() => setAddressModalOpen(false)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField name="contact_person_name" label="Contact Name" required>
                                <input
                                    id="contact_person_name"
                                    required
                                    value={addrForm.contact_person_name ?? ''}
                                    onChange={(e) => setAddrForm({ ...addrForm, contact_person_name: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="contact_person_number" label="Contact Phone" required>
                                <input
                                    id="contact_person_number"
                                    required
                                    value={addrForm.contact_person_number ?? ''}
                                    onChange={(e) => setAddrForm({ ...addrForm, contact_person_number: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="address_type" label="Address Type" required>
                                <select
                                    id="address_type"
                                    value={addrForm.address_type ?? 'home'}
                                    onChange={(e) => setAddrForm({ ...addrForm, address_type: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                >
                                    <option value="home">Home</option>
                                    <option value="office">Office</option>
                                    <option value="other">Other</option>
                                </select>
                            </FormField>
                            <FormField name="house" label="Block / House">
                                <input
                                    id="house"
                                    value={addrForm.house ?? ''}
                                    onChange={(e) => setAddrForm({ ...addrForm, house: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="road" label="Road / Street">
                                <input
                                    id="road"
                                    value={addrForm.road ?? ''}
                                    onChange={(e) => setAddrForm({ ...addrForm, road: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="floor" label="Floor / Unit">
                                <input
                                    id="floor"
                                    value={addrForm.floor ?? ''}
                                    onChange={(e) => setAddrForm({ ...addrForm, floor: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="address" label="Full Address" required className="sm:col-span-2">
                                <textarea
                                    id="address"
                                    rows={2}
                                    required
                                    value={addrForm.address ?? ''}
                                    onChange={(e) => setAddrForm({ ...addrForm, address: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                />
                            </FormField>
                            <FormField name="latitude" label="Latitude">
                                <input
                                    id="latitude"
                                    value={String(addrForm.latitude ?? '')}
                                    onChange={(e) => setAddrForm({ ...addrForm, latitude: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                                />
                            </FormField>
                            <FormField name="longitude" label="Longitude">
                                <input
                                    id="longitude"
                                    value={String(addrForm.longitude ?? '')}
                                    onChange={(e) => setAddrForm({ ...addrForm, longitude: e.target.value })}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-mono"
                                />
                            </FormField>
                        </div>

                        <div className="flex justify-end gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setAddressModalOpen(false)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingAddr}
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingAddr ? 'Saving...' : 'Save Address'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* Payment Reference Modal */}
            {refModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
                    <form
                        onSubmit={submitPaymentRef}
                        className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl space-y-4"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <Receipt className="h-4 w-4 text-teal-700" />
                                Payment Reference Code
                            </h3>
                            <button type="button" onClick={() => setRefModalOpen(false)} className="text-slate-400">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <FormField name="transaction_reference" label="Transaction Reference (max 30 chars)" required>
                            <input
                                id="transaction_reference"
                                maxLength={30}
                                required
                                value={txRef}
                                onChange={(e) => setTxRef(e.target.value)}
                                placeholder="e.g. PAYNOW-88412"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-teal-700 focus:outline-none"
                            />
                        </FormField>

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRefModalOpen(false)}
                                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingRef}
                                className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingRef ? 'Saving...' : 'Save Reference'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export default function Show(props: OrdersShowProps) {
    const { order } = props;
    return (
        <AdminShell
            title={`Order #${order.display_id || order.id}`}
            subtitle={`${order.store?.name ?? 'Store'} · ${order.zone?.name ?? 'Zone'} · ${order.module?.module_name ?? 'Module'}`}
            actions={
                <div className="flex flex-wrap items-center gap-2">
                    <Link
                        href="/admin/order/list/all"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Orders
                    </Link>
                    <a
                        href={`/admin/order/generate-invoice/${order.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                        <FileText className="h-3.5 w-3.5" />
                        A4 Invoice
                    </a>
                    <a
                        href={`/admin/order/print-invoice/${order.id}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        80mm Thermal
                    </a>
                </div>
            }
        >
            <Head title={`Order #${order.display_id || order.id}`} />
            <OrdersShowContent {...props} />
        </AdminShell>
    );
}
