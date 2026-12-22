import { Head, Link, router } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    CheckCircle2,
    FileImage,
    MapPin,
    Pill,
    Plus,
    Send,
    Store as StoreIcon,
    Trash2,
    User,
    X,
    ZoomIn,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import { formatCurrency, formatDateTime } from '@/lib/format';

interface RxAddress {
    contact_person_name?: string | null;
    contact_person_number?: string | null;
    address?: string | null;
    floor?: string | null;
    house?: string | null;
    road?: string | null;
}

interface RxOfferItem {
    id?: number;
    item_id?: number | null;
    name: string;
    variant?: string | null;
    quantity: number;
    price: number;
    discount: number;
    discount_type?: 'amount' | 'percent' | string;
}

interface RxOffer {
    id: number;
    store_id: number;
    status: string;
    stock_reserved?: boolean;
    distance?: number | null;
    delivery_fee?: number | null;
    created_at?: string | null;
    store?: { id: number; name: string; phone?: string | null } | null;
    items?: RxOfferItem[];
}

interface EligiblePharmacyOption {
    id: number;
    name: string;
    phone?: string | null;
    email?: string | null;
    distance?: number | null;
}

interface PharmacyCatalogOption {
    id: number;
    name: string;
    price: number;
    discount?: number;
    discount_type?: 'amount' | 'percent' | string;
    store_id?: number | null;
}

interface RxRequestDetail {
    id: number;
    status: string;
    order_type?: string | null;
    images?: string[] | string | null;
    images_full_url?: string[];
    instructions?: string | null;
    address?: RxAddress | string | null;
    assigned_store_id?: number | null;
    assigned_at?: string | null;
    cancelled_at?: string | null;
    created_at?: string | null;
    customer?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null; email?: string | null } | null;
    user?: { id: number; f_name?: string | null; l_name?: string | null; phone?: string | null; email?: string | null } | null;
    zone?: { id: number; name: string } | null;
    assigned_store?: EligiblePharmacyOption | null;
    assignedStore?: EligiblePharmacyOption | null;
    offers?: RxOffer[];
}

interface PrescriptionsShowProps {
    prescriptionRequest: RxRequestDetail;
    offers?: RxOffer[];
    assignableStores?: EligiblePharmacyOption[];
    eligibleStores?: EligiblePharmacyOption[];
    catalogItems?: PharmacyCatalogOption[];
    items?: PharmacyCatalogOption[];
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

function parseAddress(raw: RxAddress | string | null | undefined): RxAddress {
    if (!raw) return {};
    if (typeof raw !== 'string') return raw;
    try {
        return JSON.parse(raw) as RxAddress;
    } catch {
        return {};
    }
}

function resolveImages(rx: RxRequestDetail): string[] {
    if (Array.isArray(rx.images_full_url) && rx.images_full_url.length > 0) {
        return rx.images_full_url;
    }
    const raw = rx.images;
    if (!raw) return [];
    const arr = Array.isArray(raw)
        ? raw
        : (() => {
              try {
                  return JSON.parse(raw) as unknown[];
              } catch {
                  return [];
              }
          })();
    return arr
        .filter((x): x is string => typeof x === 'string' && x.length > 0)
        .map((img) => (img.startsWith('http') ? img : `/storage/prescription/${img}`));
}

function PrescriptionsShowContent({
    prescriptionRequest: rx,
    offers: propOffers,
    assignableStores,
    eligibleStores,
    catalogItems,
    items,
}: PrescriptionsShowProps) {
    const toast = useToast();

    const attachments = useMemo(() => resolveImages(rx), [rx]);
    const address = useMemo(() => parseAddress(rx.address), [rx.address]);
    const person = rx.customer ?? rx.user;
    const assignedStore = rx.assigned_store ?? rx.assignedStore ?? null;
    const pharmacyOptions = assignableStores ?? eligibleStores ?? [];
    const offerList = propOffers ?? rx.offers ?? [];
    const catalog = catalogItems ?? items ?? [];

    const [activeImageIdx, setActiveImageIdx] = useState(0);
    const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

    // Pharmacy assignment
    const [assignStoreId, setAssignStoreId] = useState(
        rx.assigned_store_id ? String(rx.assigned_store_id) : pharmacyOptions[0]?.id ? String(pharmacyOptions[0].id) : '',
    );
    const [assigning, setAssigning] = useState(false);

    // Offer Builder State
    const [offerStoreId, setOfferStoreId] = useState(
        rx.assigned_store_id ? String(rx.assigned_store_id) : pharmacyOptions[0]?.id ? String(pharmacyOptions[0].id) : '',
    );
    const [deliveryFee, setDeliveryFee] = useState('0');
    const [stockReserved, setStockReserved] = useState(true);
    const [offerLines, setOfferLines] = useState<RxOfferItem[]>([]);
    const [selectedCatalogId, setSelectedCatalogId] = useState('');
    const [customName, setCustomName] = useState('');
    const [customVariant, setCustomVariant] = useState('');
    const [customQty, setCustomQty] = useState('1');
    const [customPrice, setCustomPrice] = useState('0');
    const [customDiscount, setCustomDiscount] = useState('0');
    const [submittingOffer, setSubmittingOffer] = useState(false);

    const handleAssignPharmacy = async (e: FormEvent) => {
        e.preventDefault();
        if (!assignStoreId) {
            toast.error('Select a pharmacy');
            return;
        }
        setAssigning(true);
        try {
            await axios.post(`/admin/prescription-request/assign/${rx.id}`, {
                store_id: Number(assignStoreId),
            });
            toast.success('Pharmacy assigned to prescription request');
            setOfferStoreId(assignStoreId);
            router.reload();
        } catch (err) {
            toast.error('Assignment failed', extractAxiosError(err, 'Unable to assign pharmacy.'));
        } finally {
            setAssigning(false);
        }
    };

    const pickCatalogItem = (idStr: string) => {
        setSelectedCatalogId(idStr);
        const found = catalog.find((c) => String(c.id) === idStr);
        if (found) {
            setCustomName(found.name);
            setCustomPrice(String(found.price));
            setCustomDiscount(String(found.discount ?? 0));
        }
    };

    const addOfferLine = () => {
        const trimmedName = customName.trim();
        if (!trimmedName) {
            toast.error('Medicine name required');
            return;
        }
        const qty = Math.max(1, Number(customQty || 1));
        const price = Math.max(0, Number(customPrice || 0));
        const discount = Math.max(0, Number(customDiscount || 0));

        setOfferLines((prev) => [
            ...prev,
            {
                item_id: selectedCatalogId ? Number(selectedCatalogId) : null,
                name: trimmedName,
                variant: customVariant.trim() || null,
                quantity: qty,
                price,
                discount,
                discount_type: 'amount',
            },
        ]);
        setSelectedCatalogId('');
        setCustomName('');
        setCustomVariant('');
        setCustomQty('1');
        setCustomPrice('0');
        setCustomDiscount('0');
    };

    const offerTotals = useMemo(() => {
        const itemsGross = offerLines.reduce((acc, l) => acc + l.price * l.quantity, 0);
        const itemsDiscount = offerLines.reduce((acc, l) => acc + l.discount * l.quantity, 0);
        const fee = Math.max(0, Number(deliveryFee || 0));
        const grandTotal = Math.max(0, itemsGross - itemsDiscount + fee);
        return { itemsGross, itemsDiscount, fee, grandTotal };
    }, [offerLines, deliveryFee]);

    const submitOffer = async (e: FormEvent) => {
        e.preventDefault();
        if (!offerStoreId) {
            toast.error('Pharmacy required', 'Select the pharmacy submitting this offer.');
            return;
        }
        if (offerLines.length === 0) {
            toast.error('Add items', 'Add at least one medicine line to submit an offer.');
            return;
        }
        setSubmittingOffer(true);
        try {
            await axios.post(`/admin/prescription-request/offer/${rx.id}`, {
                store_id: Number(offerStoreId),
                delivery_fee: Number(deliveryFee || 0),
                stock_reserved: stockReserved,
                items: offerLines,
            });
            toast.success('Prescription offer submitted');
            setOfferLines([]);
            router.reload();
        } catch (err) {
            toast.error('Offer failed', extractAxiosError(err, 'Unable to submit prescription offer.'));
        } finally {
            setSubmittingOffer(false);
        }
    };

    return (
        <div className="space-y-5">
            {/* Top Status & Meta */}
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                    <StatusBadge status={rx.status} />
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                        {(rx.order_type ?? 'delivery').replace(/_/g, ' ')}
                    </span>
                    {rx.zone?.name && (
                        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                            {rx.zone.name}
                        </span>
                    )}
                </div>
                <span className="text-xs text-slate-500">Submitted {formatDateTime(rx.created_at)}</span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left 5 Cols: Rx Attachment Preview + Patient Info + Assignment */}
                <div className="lg:col-span-5 space-y-5">
                    {/* Rx Attachment Preview */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <div className="flex items-center justify-between">
                            <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                                <FileImage className="h-4 w-4 text-teal-700" />
                                Rx Attachment Preview ({attachments.length})
                            </h3>
                            {attachments[activeImageIdx] && (
                                <button
                                    type="button"
                                    onClick={() => setLightboxUrl(attachments[activeImageIdx])}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
                                >
                                    <ZoomIn className="h-3.5 w-3.5" />
                                    Enlarge
                                </button>
                            )}
                        </div>

                        {attachments.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 py-10 text-center text-xs text-slate-400">
                                No prescription image attachments uploaded.
                            </div>
                        ) : (
                            <>
                                <div
                                    onClick={() => setLightboxUrl(attachments[activeImageIdx])}
                                    className="cursor-zoom-in overflow-hidden rounded-xl border border-slate-200 bg-slate-950/5"
                                >
                                    <img
                                        src={attachments[activeImageIdx]}
                                        alt={`Prescription ${activeImageIdx + 1}`}
                                        className="h-72 w-full object-contain"
                                    />
                                </div>
                                {attachments.length > 1 && (
                                    <div className="flex flex-wrap gap-2">
                                        {attachments.map((url, idx) => (
                                            <button
                                                key={idx}
                                                type="button"
                                                onClick={() => setActiveImageIdx(idx)}
                                                className={`h-14 w-14 overflow-hidden rounded-lg border-2 ${
                                                    idx === activeImageIdx ? 'border-teal-700' : 'border-slate-200 opacity-75'
                                                }`}
                                            >
                                                <img src={url} alt={`Thumb ${idx + 1}`} className="h-full w-full object-cover" />
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}

                        {rx.instructions && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                                <p className="font-semibold text-[11px] uppercase tracking-wider text-amber-800">
                                    Patient Instructions
                                </p>
                                <p className="mt-1">{rx.instructions}</p>
                            </div>
                        )}
                    </div>

                    {/* Patient & Address */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 text-xs">
                        <div>
                            <h4 className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1">
                                <User className="h-3.5 w-3.5 text-teal-700" />
                                Patient / Customer
                            </h4>
                            <p className="font-semibold text-slate-800">
                                {person ? `${person.f_name ?? ''} ${person.l_name ?? ''}` : 'Guest'}
                            </p>
                            <p className="text-slate-500">
                                {person?.phone ?? '—'} {person?.email ? `· ${person.email}` : ''}
                            </p>
                        </div>
                        <div className="border-t border-slate-100 pt-3">
                            <h4 className="font-semibold text-slate-900 flex items-center gap-1.5 mb-1">
                                <MapPin className="h-3.5 w-3.5 text-teal-700" />
                                Delivery Address
                            </h4>
                            <p className="text-slate-700">{address.address || 'No street address provided'}</p>
                            {(address.contact_person_name || address.contact_person_number) && (
                                <p className="text-slate-500 mt-0.5">
                                    {address.contact_person_name ?? ''} {address.contact_person_number ?? ''}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* Eligible Pharmacy Assignment */}
                    <form onSubmit={handleAssignPharmacy}>
                        <FormSection
                            title="Eligible Pharmacy Assignment"
                            description="Route this prescription to an eligible pharmacy within the patient's zone."
                            columns={1}
                        >
                            {assignedStore && (
                                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900 flex items-center justify-between">
                                    <span className="inline-flex items-center gap-1.5 font-semibold">
                                        <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                                        Assigned: {assignedStore.name}
                                    </span>
                                    {rx.assigned_at && <span className="text-[11px]">{formatDateTime(rx.assigned_at)}</span>}
                                </div>
                            )}

                            <FormField name="assign_store_id" label="Eligible Pharmacy" required>
                                <select
                                    id="assign_store_id"
                                    value={assignStoreId}
                                    onChange={(e) => setAssignStoreId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                >
                                    <option value="">Select pharmacy...</option>
                                    {pharmacyOptions.map((st) => (
                                        <option key={st.id} value={st.id}>
                                            {st.name}
                                            {st.phone ? ` (${st.phone})` : ''}
                                            {typeof st.distance === 'number' ? ` · ${st.distance.toFixed(1)} km` : ''}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <div className="flex justify-end">
                                <button
                                    type="submit"
                                    disabled={assigning || !assignStoreId}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                                >
                                    <StoreIcon className="h-3.5 w-3.5" />
                                    {assigning ? 'Assigning...' : assignedStore ? 'Reassign Pharmacy' : 'Assign Pharmacy'}
                                </button>
                            </div>
                        </FormSection>
                    </form>
                </div>

                {/* Right 7 Cols: Existing Offers + Pharmacy Offer Submission Builder */}
                <div className="lg:col-span-7 space-y-5">
                    {/* Existing Offers */}
                    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
                        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                            <Pill className="h-4 w-4 text-teal-700" />
                            Submitted Pharmacy Offers ({offerList.length})
                        </h3>

                        {offerList.length === 0 ? (
                            <p className="text-xs text-slate-500">
                                No pharmacy offers submitted yet. Use the offer builder below to prepare a quote.
                            </p>
                        ) : (
                            <div className="space-y-3">
                                {offerList.map((offer) => {
                                    const itemsTotal = (offer.items ?? []).reduce(
                                        (acc, it) => acc + (Number(it.price) - Number(it.discount ?? 0)) * Number(it.quantity),
                                        0,
                                    );
                                    return (
                                        <div
                                            key={offer.id}
                                            className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs"
                                        >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-bold text-slate-900">
                                                        {offer.store?.name ?? `Store #${offer.store_id}`}
                                                    </span>
                                                    <StatusBadge status={offer.status} />
                                                    {offer.stock_reserved && (
                                                        <span className="rounded bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                                            Stock Reserved
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="font-bold tabular-nums text-teal-800">
                                                    Quote: {formatCurrency(itemsTotal + Number(offer.delivery_fee ?? 0))}
                                                </span>
                                            </div>

                                            {(offer.items?.length ?? 0) > 0 && (
                                                <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                                                    {offer.items!.map((line, i) => (
                                                        <div key={i} className="flex items-center justify-between px-3 py-2">
                                                            <div>
                                                                <span className="font-semibold text-slate-900">{line.name}</span>
                                                                {line.variant && (
                                                                    <span className="ml-1.5 text-slate-500">({line.variant})</span>
                                                                )}
                                                            </div>
                                                            <div className="tabular-nums text-slate-700">
                                                                {line.quantity} × {formatCurrency(line.price)}
                                                                {line.discount > 0 ? ` (-${formatCurrency(line.discount)})` : ''}
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}

                                            <div className="flex flex-wrap justify-between text-[11px] text-slate-500">
                                                <span>Delivery Fee: {formatCurrency(offer.delivery_fee ?? 0)}</span>
                                                {typeof offer.distance === 'number' && (
                                                    <span>Distance: {offer.distance.toFixed(2)} km</span>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Pharmacy Offer Submission Builder */}
                    <form onSubmit={submitOffer}>
                        <FormSection
                            title="Pharmacy Offer Submission Builder"
                            description="Assemble prescribed medicines, pricing, and delivery fee to quote the customer."
                            columns={2}
                        >
                            <FormField name="offer_store_id" label="Quoting Pharmacy" required>
                                <select
                                    id="offer_store_id"
                                    value={offerStoreId}
                                    onChange={(e) => setOfferStoreId(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                                >
                                    <option value="">Select pharmacy...</option>
                                    {pharmacyOptions.map((st) => (
                                        <option key={st.id} value={st.id}>
                                            {st.name}
                                        </option>
                                    ))}
                                </select>
                            </FormField>

                            <FormField name="delivery_fee" label="Delivery Fee (S$)">
                                <input
                                    id="delivery_fee"
                                    type="number"
                                    step="0.01"
                                    min={0}
                                    value={deliveryFee}
                                    onChange={(e) => setDeliveryFee(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
                                />
                            </FormField>

                            {/* Add Line Helper */}
                            <div className="md:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-3">
                                <p className="text-xs font-semibold text-slate-800">Add Medicine Line</p>

                                {catalog.length > 0 && (
                                    <select
                                        value={selectedCatalogId}
                                        onChange={(e) => pickCatalogItem(e.target.value)}
                                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                                    >
                                        <option value="">Pick from pharmacy catalog (or enter manually below)...</option>
                                        {catalog.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name} — {formatCurrency(c.price)}
                                            </option>
                                        ))}
                                    </select>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-end">
                                    <div className="sm:col-span-2">
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Medicine Name</label>
                                        <input
                                            value={customName}
                                            onChange={(e) => setCustomName(e.target.value)}
                                            placeholder="e.g. Paracetamol 500mg"
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Pack / Dose</label>
                                        <input
                                            value={customVariant}
                                            onChange={(e) => setCustomVariant(e.target.value)}
                                            placeholder="Box of 20"
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Qty</label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={customQty}
                                            onChange={(e) => setCustomQty(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-[11px] font-medium text-slate-600 mb-1">Unit S$</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min={0}
                                            value={customPrice}
                                            onChange={(e) => setCustomPrice(e.target.value)}
                                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                                        />
                                    </div>
                                    <div>
                                        <button
                                            type="button"
                                            onClick={addOfferLine}
                                            className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                                        >
                                            <Plus className="h-3.5 w-3.5" />
                                            Add
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Draft Lines */}
                            <div className="md:col-span-2 space-y-2">
                                {offerLines.length === 0 ? (
                                    <p className="text-xs text-slate-400 text-center py-4">No medicine lines added to draft offer.</p>
                                ) : (
                                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                                        {offerLines.map((line, idx) => (
                                            <div key={idx} className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                                                <div>
                                                    <p className="font-semibold text-slate-900">{line.name}</p>
                                                    <p className="text-[11px] text-slate-500">
                                                        {line.quantity} × {formatCurrency(line.price)}
                                                        {line.variant ? ` · ${line.variant}` : ''}
                                                    </p>
                                                </div>
                                                <div className="flex items-center gap-3">
                                                    <span className="font-semibold tabular-nums">
                                                        {formatCurrency((line.price - line.discount) * line.quantity)}
                                                    </span>
                                                    <button
                                                        type="button"
                                                        onClick={() => setOfferLines((prev) => prev.filter((_, i) => i !== idx))}
                                                        className="text-rose-500 hover:text-rose-700"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <label className="md:col-span-2 flex items-center gap-2 text-xs font-medium text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={stockReserved}
                                    onChange={(e) => setStockReserved(e.target.checked)}
                                    className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                />
                                Reserve Pharmacy Inventory for this Quote
                            </label>

                            <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                                <div className="text-xs">
                                    <span className="text-slate-500">Estimated Customer Quote: </span>
                                    <strong className="text-base tabular-nums text-teal-800">
                                        {formatCurrency(offerTotals.grandTotal)}
                                    </strong>
                                </div>
                                <button
                                    type="submit"
                                    disabled={submittingOffer || offerLines.length === 0}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                                >
                                    <Send className="h-3.5 w-3.5" />
                                    {submittingOffer ? 'Submitting Offer...' : 'Submit Pharmacy Offer'}
                                </button>
                            </div>
                        </FormSection>
                    </form>
                </div>
            </div>

            {/* Lightbox Modal */}
            {lightboxUrl && (
                <div
                    onClick={() => setLightboxUrl(null)}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
                >
                    <div className="relative max-h-[90vh] max-w-4xl" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => setLightboxUrl(null)}
                            className="absolute -top-3 -right-3 rounded-full bg-white p-1.5 text-slate-700 shadow-lg"
                        >
                            <X className="h-4 w-4" />
                        </button>
                        <img src={lightboxUrl} alt="Prescription Preview" className="max-h-[85vh] rounded-xl object-contain bg-white" />
                    </div>
                </div>
            )}
        </div>
    );
}

export default function Show(props: PrescriptionsShowProps) {
    const rx = props.prescriptionRequest;
    return (
        <AdminShell
            title={`Prescription #RX-${rx.id}`}
            subtitle={`Verify uploaded Rx, assign an eligible pharmacy, and build customer quote offers.`}
            actions={
                <Link
                    href="/admin/prescription-request"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Rx Queue
                </Link>
            }
        >
            <Head title={`Prescription #RX-${rx.id}`} />
            <PrescriptionsShowContent {...props} />
        </AdminShell>
    );
}
