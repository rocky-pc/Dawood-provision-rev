import { Head, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Building2,
    CreditCard,
    Info,
    Loader2,
    Pencil,
    Plus,
    Save,
    ShoppingBag,
    Store,
    Trash2,
    Truck,
    X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { DataTable, type ColumnDef } from '@/components/ui/DataTable';
import { FormField, FormSection } from '@/components/ui/FormSection';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { SharedPageProps } from '@/types';

type BusinessTab = 'general' | 'order' | 'store' | 'deliveryman' | 'offline';

interface OfflineMethodField {
    input_name: string;
    input_data: string;
}

interface OfflineMethodInfo {
    customer_input: string;
    customer_placeholder: string;
    is_required: boolean | number;
}

interface OfflinePaymentMethodRow {
    id: number;
    method_name: string;
    method_fields: OfflineMethodField[];
    method_informations: OfflineMethodInfo[];
    status: boolean | number;
}

interface BusinessSettingsProps {
    activeTab?: BusinessTab | string;
    tab?: string;
    settings?: Record<string, unknown>;
    offlineMethods?: OfflinePaymentMethodRow[];
    methods?: OfflinePaymentMethodRow[];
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

function strVal(obj: Record<string, unknown>, key: string, fallback = ''): string {
    const v = obj[key];
    return v === null || v === undefined ? fallback : String(v);
}

function boolVal(obj: Record<string, unknown>, key: string, fallback = false): boolean {
    const v = obj[key];
    if (v === null || v === undefined) return fallback;
    if (typeof v === 'boolean') return v;
    return Number(v) === 1 || v === 'true';
}

export default function Business({
    activeTab,
    tab,
    settings = {},
    offlineMethods,
    methods,
}: BusinessSettingsProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();
    const offlineRows = offlineMethods ?? methods ?? [];

    const resolvedInitialTab: BusinessTab = useMemo(() => {
        const candidate = activeTab ?? tab;
        if (candidate === 'order' || page.url.includes('/order')) return 'order';
        if (candidate === 'store' || candidate === 'vendor' || page.url.includes('/store')) return 'store';
        if (candidate === 'deliveryman' || page.url.includes('/deliveryman')) return 'deliveryman';
        if (candidate === 'offline' || page.url.includes('offline-payment')) return 'offline';
        return 'general';
    }, [activeTab, tab, page.url]);

    const [currentTab, setCurrentTab] = useState<BusinessTab>(resolvedInitialTab);

    // 1. General Business Setup
    const [businessName, setBusinessName] = useState(strVal(settings, 'business_name', 'Dawood Provision'));
    const [email, setEmail] = useState(strVal(settings, 'email_address', 'support@dawoodprovision.sg'));
    const [phone, setPhone] = useState(strVal(settings, 'phone', '+65 6000 0000'));
    const [address, setAddress] = useState(strVal(settings, 'address', 'Potong Pasir Ave 1, Singapore 350137'));
    const [country, setCountry] = useState(strVal(settings, 'country', 'SG'));
    const [timezone, setTimezone] = useState(strVal(settings, 'timezone', 'Asia/Singapore'));
    const [currency, setCurrency] = useState(strVal(settings, 'currency', 'SGD'));
    const [currencyPos, setCurrencyPos] = useState(strVal(settings, 'currency_symbol_position', 'left'));
    const [digitDecimal, setDigitDecimal] = useState(strVal(settings, 'digit_after_decimal_point', '2'));
    const [copyrightText, setCopyrightText] = useState(strVal(settings, 'footer_text', 'Copyright © Dawood Provision Singapore'));
    const [guestCheckout, setGuestCheckout] = useState(boolVal(settings, 'guest_checkout_status', true));
    const [scheduleOrder, setScheduleOrder] = useState(boolVal(settings, 'schedule_order', true));
    const [homeDelivery, setHomeDelivery] = useState(boolVal(settings, 'home_delivery_status', true));
    const [takeaway, setTakeaway] = useState(boolVal(settings, 'takeaway_status', true));
    const [savingGeneral, setSavingGeneral] = useState(false);

    // 2. Order & Refund Settings
    const [orderDeliveryVerification, setOrderDeliveryVerification] = useState(
        boolVal(settings, 'order_delivery_verification', false),
    );
    const [orderConfirmationModel, setOrderConfirmationModel] = useState(
        strVal(settings, 'order_confirmation_model', 'deliveryman'),
    );
    const [minOrderAmount, setMinOrderAmount] = useState(strVal(settings, 'minimum_order_amount', '0'));
    const [additionalChargeStatus, setAdditionalChargeStatus] = useState(
        boolVal(settings, 'additional_charge_status', false),
    );
    const [additionalChargeName, setAdditionalChargeName] = useState(
        strVal(settings, 'additional_charge_name', 'Platform & Packaging Fee'),
    );
    const [additionalChargeAmount, setAdditionalChargeAmount] = useState(strVal(settings, 'additional_charge', '0'));
    const [refundActiveStatus, setRefundActiveStatus] = useState(boolVal(settings, 'refund_active_status', true));
    const [instantOrder, setInstantOrder] = useState(boolVal(settings, 'instant_order', true));
    const [repeatOrderStatus, setRepeatOrderStatus] = useState(boolVal(settings, 'repeat_order_status', true));
    const [savingOrder, setSavingOrder] = useState(false);

    // 3. Store / Vendor Settings
    const [adminCommission, setAdminCommission] = useState(strVal(settings, 'admin_commission', '10'));
    const [deliveryChargeCommission, setDeliveryChargeCommission] = useState(
        strVal(settings, 'delivery_charge_comission', '0'),
    );
    const [storeSelfReg, setStoreSelfReg] = useState(boolVal(settings, 'toggle_store_registration', true));
    const [storeCanCancel, setStoreCanCancel] = useState(boolVal(settings, 'canceled_by_store', true));
    const [cashInHandOverflow, setCashInHandOverflow] = useState(
        boolVal(settings, 'cash_in_hand_overflow_store', false),
    );
    const [maxCashInHandStore, setMaxCashInHandStore] = useState(
        strVal(settings, 'cash_in_hand_overflow_store_amount', '500'),
    );
    const [minWithdrawStore, setMinWithdrawStore] = useState(strVal(settings, 'min_amount_to_pay_store', '50'));
    const [savingStore, setSavingStore] = useState(false);

    // 4. Deliveryman Settings (Panel-Managed Only: NO DM App Setup, NO DM Loyalty, NO DM Referral!)
    const [dmMaxOrders, setDmMaxOrders] = useState(strVal(settings, 'dm_maximum_orders', '3'));
    const [dmTipsStatus, setDmTipsStatus] = useState(boolVal(settings, 'dm_tips_status', true));
    const [dmCanCancel, setDmCanCancel] = useState(boolVal(settings, 'canceled_by_deliveryman', false));
    const [dmSelfReg, setDmSelfReg] = useState(boolVal(settings, 'toggle_dm_registration', false));
    const [dmCashOverflow, setDmCashOverflow] = useState(boolVal(settings, 'cash_in_hand_overflow_delivery_man', true));
    const [dmMaxCashInHand, setDmMaxCashInHand] = useState(strVal(settings, 'dm_max_cash_in_hand', '500'));
    const [dmMinPayAmount, setDmMinPayAmount] = useState(strVal(settings, 'min_amount_to_pay_dm', '20'));
    const [savingDm, setSavingDm] = useState(false);

    // 5. Offline Payment Methods CRUD
    const [offlineModalOpen, setOfflineModalOpen] = useState(false);
    const [editingOfflineId, setEditingOfflineId] = useState<number | null>(null);
    const [methodName, setMethodName] = useState('');
    const [methodFields, setMethodFields] = useState<OfflineMethodField[]>([
        { input_name: 'Bank / PayNow UEN', input_data: '' },
    ]);
    const [methodInfos, setMethodInfos] = useState<OfflineMethodInfo[]>([
        { customer_input: 'Transaction Reference ID', customer_placeholder: 'e.g. PN20261234', is_required: true },
    ]);
    const [savingOffline, setSavingOffline] = useState(false);
    const [deleteOfflineId, setDeleteOfflineId] = useState<number | null>(null);

    const saveGeneral = async (e: FormEvent) => {
        e.preventDefault();
        setSavingGeneral(true);
        try {
            await axios.post('/admin/business-settings/business-setup', {
                business_name: businessName,
                email_address: email,
                phone,
                address,
                country,
                timezone,
                currency,
                currency_symbol_position: currencyPos,
                digit_after_decimal_point: Number(digitDecimal || 2),
                footer_text: copyrightText,
                guest_checkout_status: guestCheckout ? 1 : 0,
                schedule_order: scheduleOrder ? 1 : 0,
                home_delivery_status: homeDelivery ? 1 : 0,
                takeaway_status: takeaway ? 1 : 0,
            });
            toast.success('General business settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update business setup.'));
        } finally {
            setSavingGeneral(false);
        }
    };

    const saveOrderSettings = async (e: FormEvent) => {
        e.preventDefault();
        setSavingOrder(true);
        try {
            await axios.post('/admin/business-settings/business-setup/order-update', {
                order_delivery_verification: orderDeliveryVerification ? 1 : 0,
                order_confirmation_model: orderConfirmationModel,
                minimum_order_amount: Number(minOrderAmount || 0),
                additional_charge_status: additionalChargeStatus ? 1 : 0,
                additional_charge_name: additionalChargeName,
                additional_charge: Number(additionalChargeAmount || 0),
                refund_active_status: refundActiveStatus ? 1 : 0,
                instant_order: instantOrder ? 1 : 0,
                repeat_order_status: repeatOrderStatus ? 1 : 0,
            });
            toast.success('Order & refund settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update order settings.'));
        } finally {
            setSavingOrder(false);
        }
    };

    const saveStoreSettings = async (e: FormEvent) => {
        e.preventDefault();
        setSavingStore(true);
        try {
            await axios.post('/admin/business-settings/business-setup', {
                admin_commission: Number(adminCommission || 0),
                delivery_charge_comission: Number(deliveryChargeCommission || 0),
                toggle_store_registration: storeSelfReg ? 1 : 0,
                canceled_by_store: storeCanCancel ? 1 : 0,
                cash_in_hand_overflow_store: cashInHandOverflow ? 1 : 0,
                cash_in_hand_overflow_store_amount: Number(maxCashInHandStore || 0),
                min_amount_to_pay_store: Number(minWithdrawStore || 0),
            });
            toast.success('Store & vendor settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update store settings.'));
        } finally {
            setSavingStore(false);
        }
    };

    const saveDmSettings = async (e: FormEvent) => {
        e.preventDefault();
        setSavingDm(true);
        try {
            await axios.post('/admin/business-settings/business-setup/dm-update', {
                dm_maximum_orders: Number(dmMaxOrders || 1),
                dm_tips_status: dmTipsStatus ? 1 : 0,
                canceled_by_deliveryman: dmCanCancel ? 1 : 0,
                toggle_dm_registration: dmSelfReg ? 1 : 0,
                cash_in_hand_overflow_delivery_man: dmCashOverflow ? 1 : 0,
                dm_max_cash_in_hand: Number(dmMaxCashInHand || 0),
                min_amount_to_pay_dm: Number(dmMinPayAmount || 0),
            });
            toast.success('Deliveryman settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to update deliveryman settings.'));
        } finally {
            setSavingDm(false);
        }
    };

    const openOfflineCreate = () => {
        setEditingOfflineId(null);
        setMethodName('');
        setMethodFields([{ input_name: 'PayNow UEN', input_data: '' }]);
        setMethodInfos([{ customer_input: 'Transaction Ref', customer_placeholder: 'Enter UEN ref', is_required: true }]);
        setOfflineModalOpen(true);
    };

    const openOfflineEdit = (row: OfflinePaymentMethodRow) => {
        setEditingOfflineId(row.id);
        setMethodName(row.method_name);
        setMethodFields(row.method_fields?.length ? row.method_fields : [{ input_name: '', input_data: '' }]);
        setMethodInfos(
            row.method_informations?.length
                ? row.method_informations
                : [{ customer_input: '', customer_placeholder: '', is_required: true }],
        );
        setOfflineModalOpen(true);
    };

    const saveOfflineMethod = async (e: FormEvent) => {
        e.preventDefault();
        if (!methodName.trim()) {
            toast.error('Method name required');
            return;
        }
        setSavingOffline(true);
        try {
            const payload = {
                method_name: methodName.trim(),
                method_fields: methodFields,
                method_informations: methodInfos.map((i) => ({
                    ...i,
                    is_required: i.is_required ? 1 : 0,
                })),
            };
            if (editingOfflineId) {
                await axios.put(`/admin/business-settings/offline-payment/update/${editingOfflineId}`, payload);
                toast.success('Offline payment method updated');
            } else {
                await axios.post('/admin/business-settings/offline-payment/store', payload);
                toast.success('Offline payment method created');
            }
            setOfflineModalOpen(false);
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractAxiosError(err, 'Unable to save offline payment method.'));
        } finally {
            setSavingOffline(false);
        }
    };

    const toggleOfflineStatus = async (row: OfflinePaymentMethodRow) => {
        await axios.post(`/admin/business-settings/offline-payment/status/${row.id}`);
        toast.success(`${row.method_name} status updated`);
        router.reload();
    };

    const confirmDeleteOffline = async () => {
        if (!deleteOfflineId) return;
        await axios.delete(`/admin/business-settings/offline-payment/delete/${deleteOfflineId}`);
        toast.success('Offline payment method deleted');
        setDeleteOfflineId(null);
        router.reload();
    };

    const offlineColumns: ColumnDef<OfflinePaymentMethodRow>[] = [
        {
            id: 'method_name',
            header: 'Method Name',
            accessor: (row) => <span className="font-semibold text-slate-900">{row.method_name}</span>,
        },
        {
            id: 'fields',
            header: 'Payment Account Info',
            accessor: (row) => (
                <div className="space-y-0.5 text-xs text-slate-600">
                    {(row.method_fields ?? []).map((f, idx) => (
                        <div key={idx}>
                            <span className="font-medium text-slate-800">{f.input_name}:</span> {f.input_data}
                        </div>
                    ))}
                </div>
            ),
        },
        {
            id: 'customer_info',
            header: 'Customer Proof Fields',
            accessor: (row) => (
                <div className="flex flex-wrap gap-1">
                    {(row.method_informations ?? []).map((inf, idx) => (
                        <span
                            key={idx}
                            className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                        >
                            {inf.customer_input}
                            {inf.is_required ? ' *' : ''}
                        </span>
                    ))}
                </div>
            ),
        },
        {
            id: 'status',
            header: 'Status',
            align: 'center',
            accessor: (row) => (
                <div className="flex justify-center">
                    <StatusToggle
                        checked={Boolean(Number(row.status))}
                        label={`Toggle ${row.method_name}`}
                        onToggle={() => toggleOfflineStatus(row)}
                    />
                </div>
            ),
        },
        {
            id: 'actions',
            header: 'Actions',
            align: 'right',
            accessor: (row) => (
                <div className="inline-flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => openOfflineEdit(row)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Edit"
                    >
                        <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                        type="button"
                        onClick={() => setDeleteOfflineId(row.id)}
                        className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                        title="Delete"
                    >
                        <Trash2 className="h-3.5 w-3.5" />
                    </button>
                </div>
            ),
        },
    ];

    const tabs: Array<{ key: BusinessTab; label: string; icon: typeof Building2 }> = [
        { key: 'general', label: 'General Setup', icon: Building2 },
        { key: 'order', label: 'Order & Refund', icon: ShoppingBag },
        { key: 'store', label: 'Store / Vendor', icon: Store },
        { key: 'deliveryman', label: 'Deliveryman (Panel)', icon: Truck },
        { key: 'offline', label: 'Offline Payment Methods', icon: CreditCard },
    ];

    return (
        <AdminShell
            title="Business Settings"
            subtitle="Configure Singapore marketplace operations, order rules, vendor commissions, panel-managed fleet limits, and offline PayNow methods."
        >
            <Head title="Business Settings" />

            <div className="space-y-5">
                {/* Tab Bar */}
                <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
                    {tabs.map((t) => {
                        const Icon = t.icon;
                        const active = currentTab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => setCurrentTab(t.key)}
                                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                                    active
                                        ? 'bg-teal-700 text-white'
                                        : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                <Icon className="h-4 w-4" />
                                {t.label}
                            </button>
                        );
                    })}
                </div>

                {/* 1. General Business Setup */}
                {currentTab === 'general' && (
                    <form onSubmit={saveGeneral} className="space-y-5">
                        <FormSection
                            title="Company Information & Locale"
                            description="Core Dawood Provision identity, Singapore timezone, and SGD currency formatting."
                            columns={3}
                        >
                            <FormField name="business_name" label="Business Name" required>
                                <input
                                    id="business_name"
                                    type="text"
                                    value={businessName}
                                    onChange={(e) => setBusinessName(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="email_address" label="Support Email" required>
                                <input
                                    id="email_address"
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="phone" label="Support Phone" required>
                                <input
                                    id="phone"
                                    type="text"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="address" label="Headquarters Address" className="md:col-span-2">
                                <input
                                    id="address"
                                    type="text"
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="country" label="Country">
                                <input
                                    id="country"
                                    type="text"
                                    value={country}
                                    onChange={(e) => setCountry(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="timezone" label="Time Zone">
                                <input
                                    id="timezone"
                                    type="text"
                                    value={timezone}
                                    onChange={(e) => setTimezone(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="currency" label="Currency Code">
                                <input
                                    id="currency"
                                    type="text"
                                    value={currency}
                                    onChange={(e) => setCurrency(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                            <FormField name="currency_pos" label="Currency Position & Decimals">
                                <div className="flex gap-2">
                                    <select
                                        value={currencyPos}
                                        onChange={(e) => setCurrencyPos(e.target.value)}
                                        className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-teal-700 focus:outline-none"
                                    >
                                        <option value="left">Left (S$10.00)</option>
                                        <option value="right">Right (10.00S$)</option>
                                    </select>
                                    <input
                                        type="number"
                                        min={0}
                                        max={4}
                                        value={digitDecimal}
                                        onChange={(e) => setDigitDecimal(e.target.value)}
                                        className="w-20 rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
                                    />
                                </div>
                            </FormField>
                            <FormField name="footer_text" label="Footer Copyright Text" className="md:col-span-3">
                                <input
                                    id="footer_text"
                                    type="text"
                                    value={copyrightText}
                                    onChange={(e) => setCopyrightText(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                        </FormSection>

                        <FormSection title="Checkout & Fulfillment Channels" columns={2}>
                            {[
                                { label: 'Guest Checkout', val: guestCheckout, set: setGuestCheckout },
                                { label: 'Scheduled Orders', val: scheduleOrder, set: setScheduleOrder },
                                { label: 'Home Delivery', val: homeDelivery, set: setHomeDelivery },
                                { label: 'Self Pickup / Takeaway', val: takeaway, set: setTakeaway },
                            ].map((item) => (
                                <div
                                    key={item.label}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                                >
                                    <span className="text-sm font-medium text-slate-800">{item.label}</span>
                                    <StatusToggle
                                        checked={item.val}
                                        label={item.label}
                                        onToggle={async (next) => item.set(next)}
                                    />
                                </div>
                            ))}
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingGeneral}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingGeneral ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Business Setup
                            </button>
                        </div>
                    </form>
                )}

                {/* 2. Order & Refund Settings */}
                {currentTab === 'order' && (
                    <form onSubmit={saveOrderSettings} className="space-y-5">
                        <FormSection
                            title="Order Confirmation, Packaging & Refund Rules"
                            description="Control minimum cart thresholds, OTP delivery verification, and customer refund eligibility."
                            columns={2}
                        >
                            <FormField name="order_confirmation_model" label="Order Confirmation Model">
                                <select
                                    id="order_confirmation_model"
                                    value={orderConfirmationModel}
                                    onChange={(e) => setOrderConfirmationModel(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                >
                                    <option value="store">Store / Vendor Confirms First</option>
                                    <option value="deliveryman">Deliveryman Confirms First</option>
                                </select>
                            </FormField>

                            <FormField name="minimum_order_amount" label="Minimum Order Amount (S$)">
                                <input
                                    id="minimum_order_amount"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={minOrderAmount}
                                    onChange={(e) => setMinOrderAmount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="additional_charge_name" label="Additional Charge Label">
                                <input
                                    id="additional_charge_name"
                                    type="text"
                                    value={additionalChargeName}
                                    onChange={(e) => setAdditionalChargeName(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="additional_charge" label="Additional Charge Amount (S$)">
                                <input
                                    id="additional_charge"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={additionalChargeAmount}
                                    onChange={(e) => setAdditionalChargeAmount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            {[
                                {
                                    label: 'Order Delivery Verification (OTP)',
                                    val: orderDeliveryVerification,
                                    set: setOrderDeliveryVerification,
                                },
                                { label: 'Enable Additional Charge', val: additionalChargeStatus, set: setAdditionalChargeStatus },
                                { label: 'Customer Refund Requests Active', val: refundActiveStatus, set: setRefundActiveStatus },
                                { label: 'Instant Orders Allowed', val: instantOrder, set: setInstantOrder },
                                { label: 'Repeat / Scheduled Orders', val: repeatOrderStatus, set: setRepeatOrderStatus },
                            ].map((t) => (
                                <div
                                    key={t.label}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                                >
                                    <span className="text-sm font-medium text-slate-800">{t.label}</span>
                                    <StatusToggle
                                        checked={t.val}
                                        label={t.label}
                                        onToggle={async (next) => t.set(next)}
                                    />
                                </div>
                            ))}
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingOrder}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingOrder ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Order Settings
                            </button>
                        </div>
                    </form>
                )}

                {/* 3. Store / Vendor Settings */}
                {currentTab === 'store' && (
                    <form onSubmit={saveStoreSettings} className="space-y-5">
                        <FormSection
                            title="Store Commission, Cash-in-Hand & Payout Thresholds"
                            description="Configure platform commission percentages and vendor settlement rules."
                            columns={2}
                        >
                            <FormField name="admin_commission" label="Default Admin Commission (%)">
                                <input
                                    id="admin_commission"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    value={adminCommission}
                                    onChange={(e) => setAdminCommission(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="delivery_charge_comission" label="Commission on Delivery Charge (%)">
                                <input
                                    id="delivery_charge_comission"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    value={deliveryChargeCommission}
                                    onChange={(e) => setDeliveryChargeCommission(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="cash_in_hand_overflow_store_amount" label="Store Cash-in-Hand Limit (S$)">
                                <input
                                    id="cash_in_hand_overflow_store_amount"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={maxCashInHandStore}
                                    onChange={(e) => setMaxCashInHandStore(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="min_amount_to_pay_store" label="Minimum Store Disbursement Amount (S$)">
                                <input
                                    id="min_amount_to_pay_store"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={minWithdrawStore}
                                    onChange={(e) => setMinWithdrawStore(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            {[
                                { label: 'Allow Store Self-Registration', val: storeSelfReg, set: setStoreSelfReg },
                                { label: 'Stores Can Cancel Orders', val: storeCanCancel, set: setStoreCanCancel },
                                {
                                    label: 'Enforce Store Cash-in-Hand Overflow Lock',
                                    val: cashInHandOverflow,
                                    set: setCashInHandOverflow,
                                },
                            ].map((t) => (
                                <div
                                    key={t.label}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                                >
                                    <span className="text-sm font-medium text-slate-800">{t.label}</span>
                                    <StatusToggle
                                        checked={t.val}
                                        label={t.label}
                                        onToggle={async (next) => t.set(next)}
                                    />
                                </div>
                            ))}
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingStore}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingStore ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Store Settings
                            </button>
                        </div>
                    </form>
                )}

                {/* 4. Deliveryman Settings (Panel-Managed — DM App Setup, DM Loyalty & DM Referral intentionally omitted) */}
                {currentTab === 'deliveryman' && (
                    <form onSubmit={saveDmSettings} className="space-y-5">
                        <div className="flex items-start gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
                            <Info className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
                            <div>
                                <p className="font-semibold">Panel-Managed Delivery Fleet Mode Active</p>
                                <p className="mt-0.5 text-sky-800">
                                    Riders are dispatched and tracked directly via Admin &amp; Vendor panels. Standalone Deliveryman App
                                    controls (app earnings visibility, completion photo prompt, DM loyalty points, and DM referral bonuses)
                                    are disabled at the platform level.
                                </p>
                            </div>
                        </div>

                        <FormSection
                            title="Fleet Dispatch Limits & Cash-in-Hand Controls"
                            description="Configure concurrent order limits, COD cash ceilings, and rider payout thresholds."
                            columns={3}
                        >
                            <FormField name="dm_maximum_orders" label="Max Concurrent Orders per Rider">
                                <input
                                    id="dm_maximum_orders"
                                    type="number"
                                    min="1"
                                    max="50"
                                    value={dmMaxOrders}
                                    onChange={(e) => setDmMaxOrders(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="dm_max_cash_in_hand" label="Rider Max Cash-in-Hand (S$)">
                                <input
                                    id="dm_max_cash_in_hand"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={dmMaxCashInHand}
                                    onChange={(e) => setDmMaxCashInHand(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>

                            <FormField name="min_amount_to_pay_dm" label="Min Rider Disbursement (S$)">
                                <input
                                    id="min_amount_to_pay_dm"
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    value={dmMinPayAmount}
                                    onChange={(e) => setDmMinPayAmount(e.target.value)}
                                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                                />
                            </FormField>
                        </FormSection>

                        <FormSection title="Panel Fleet Permissions" columns={2}>
                            {[
                                { label: 'Allow Customer Tips for Deliverymen', val: dmTipsStatus, set: setDmTipsStatus },
                                { label: 'Deliveryman Can Cancel Assigned Order', val: dmCanCancel, set: setDmCanCancel },
                                { label: 'Allow Public Deliveryman Registration', val: dmSelfReg, set: setDmSelfReg },
                                {
                                    label: 'Enforce Rider Cash-in-Hand Overflow Lock',
                                    val: dmCashOverflow,
                                    set: setDmCashOverflow,
                                },
                            ].map((t) => (
                                <div
                                    key={t.label}
                                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                                >
                                    <span className="text-sm font-medium text-slate-800">{t.label}</span>
                                    <StatusToggle
                                        checked={t.val}
                                        label={t.label}
                                        onToggle={async (next) => t.set(next)}
                                    />
                                </div>
                            ))}
                        </FormSection>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={savingDm}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingDm ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Deliveryman Settings
                            </button>
                        </div>
                    </form>
                )}

                {/* 5. Offline Payment Methods CRUD */}
                {currentTab === 'offline' && (
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">Offline Payment Methods</h2>
                                <p className="text-xs text-slate-500">
                                    Configure PayNow UEN, FAST Bank Transfers, and customer verification fields.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={openOfflineCreate}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800"
                            >
                                <Plus className="h-4 w-4" />
                                Add Offline Method
                            </button>
                        </div>

                        <DataTable
                            columns={offlineColumns}
                            data={offlineRows}
                            emptyState={{
                                icon: <CreditCard className="h-8 w-8" />,
                                title: 'No offline payment methods configured',
                                description: 'Add PayNow UEN or Singapore Bank Transfer instructions for checkout.',
                            }}
                        />
                    </div>
                )}
            </div>

            {/* Offline Payment Add/Edit Modal */}
            {offlineModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto"
                >
                    <form
                        onSubmit={saveOfflineMethod}
                        className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto"
                    >
                        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 className="text-base font-semibold text-slate-900">
                                {editingOfflineId ? 'Edit Offline Payment Method' : 'New Offline Payment Method'}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setOfflineModalOpen(false)}
                                className="text-slate-400 hover:text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <FormField name="offline_method_name" label="Payment Method Name" required>
                            <input
                                id="offline_method_name"
                                type="text"
                                value={methodName}
                                onChange={(e) => setMethodName(e.target.value)}
                                placeholder="e.g. PayNow Corporate UEN"
                                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/20"
                            />
                        </FormField>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-700">Payment Account Details (Shown to Customer)</span>
                                <button
                                    type="button"
                                    onClick={() => setMethodFields((p) => [...p, { input_name: '', input_data: '' }])}
                                    className="text-xs font-semibold text-teal-700 hover:underline"
                                >
                                    + Add Detail Row
                                </button>
                            </div>
                            {methodFields.map((field, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                                    <input
                                        type="text"
                                        placeholder="Field Label (e.g. UEN)"
                                        value={field.input_name}
                                        onChange={(e) =>
                                            setMethodFields((prev) =>
                                                prev.map((item, i) => (i === idx ? { ...item, input_name: e.target.value } : item)),
                                            )
                                        }
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                    />
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            placeholder="Value (e.g. 202412345K)"
                                            value={field.input_data}
                                            onChange={(e) =>
                                                setMethodFields((prev) =>
                                                    prev.map((item, i) => (i === idx ? { ...item, input_data: e.target.value } : item)),
                                                )
                                            }
                                            className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                        />
                                        {methodFields.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => setMethodFields((prev) => prev.filter((_, i) => i !== idx))}
                                                className="rounded-lg border border-rose-200 px-2 text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="space-y-2">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-700">Customer Input Verification Fields</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setMethodInfos((p) => [
                                            ...p,
                                            { customer_input: '', customer_placeholder: '', is_required: true },
                                        ])
                                    }
                                    className="text-xs font-semibold text-teal-700 hover:underline"
                                >
                                    + Add Verification Field
                                </button>
                            </div>
                            {methodInfos.map((info, idx) => (
                                <div key={idx} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                                    <input
                                        type="text"
                                        placeholder="Input Name"
                                        value={info.customer_input}
                                        onChange={(e) =>
                                            setMethodInfos((prev) =>
                                                prev.map((item, i) =>
                                                    i === idx ? { ...item, customer_input: e.target.value } : item,
                                                ),
                                            )
                                        }
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                    />
                                    <input
                                        type="text"
                                        placeholder="Placeholder"
                                        value={info.customer_placeholder}
                                        onChange={(e) =>
                                            setMethodInfos((prev) =>
                                                prev.map((item, i) =>
                                                    i === idx ? { ...item, customer_placeholder: e.target.value } : item,
                                                ),
                                            )
                                        }
                                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                                    />
                                    <div className="flex items-center justify-between gap-2">
                                        <label className="inline-flex items-center gap-1.5 text-xs text-slate-700">
                                            <input
                                                type="checkbox"
                                                checked={Boolean(info.is_required)}
                                                onChange={(e) =>
                                                    setMethodInfos((prev) =>
                                                        prev.map((item, i) =>
                                                            i === idx ? { ...item, is_required: e.target.checked } : item,
                                                        ),
                                                    )
                                                }
                                                className="h-4 w-4 rounded border-slate-300 text-teal-700"
                                            />
                                            Required
                                        </label>
                                        {methodInfos.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => setMethodInfos((prev) => prev.filter((_, i) => i !== idx))}
                                                className="rounded-lg border border-rose-200 p-1.5 text-rose-600 hover:bg-rose-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-3">
                            <button
                                type="button"
                                onClick={() => setOfflineModalOpen(false)}
                                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={savingOffline}
                                className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                            >
                                {savingOffline ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                                Save Method
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <ConfirmModal
                open={deleteOfflineId !== null}
                onOpenChange={(open) => !open && setDeleteOfflineId(null)}
                title="Delete Offline Payment Method"
                description="Are you sure you want to delete this offline payment option?"
                confirmLabel="Delete"
                tone="danger"
                onConfirm={confirmDeleteOffline}
            />
        </AdminShell>
    );
}
