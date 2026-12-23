import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    AlertTriangle,
    ArrowUpDown,
    Award,
    Bell,
    Briefcase,
    Building2,
    CheckSquare,
    Clock,
    Coins,
    CreditCard,
    Crown,
    FileText,
    Globe,
    ImagePlus,
    Info,
    Layers,
    Lightbulb,
    Loader2,
    MessageSquare,
    Package,
    Pencil,
    Pill,
    Receipt,
    RefreshCw,
    RotateCcw,
    Ruler,
    Save,
    Search,
    ShoppingBag,
    ShoppingCart,
    Sparkles,
    Store,
    Trash2,
    Truck,
    UserPlus,
    Users,
    Wallet,
    Wrench,
    X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { LocationMapPicker } from '@/components/settings/LocationMapPicker';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { StatusToggle } from '@/components/ui/StatusToggle';
import { useToast } from '@/components/ui/ToastProvider';
import { AdminShell } from '@/layouts/AdminShell';
import type { SharedPageProps } from '@/types';

type TabKey =
    | 'business'
    | 'payment'
    | 'vendor'
    | 'store'
    | 'order'
    | 'refund-settings'
    | 'deliveryman'
    | 'customer'
    | 'priority'
    | 'disbursement'
    | 'automated-message';

interface CurrencyRow {
    id: number;
    country: string;
    currency_code: string;
    currency_symbol: string;
    exchange_rate: number;
}

interface TimezoneOption {
    value: string;
    label: string;
}

interface CancelReasonRow {
    id: number;
    reason: string;
    user_type: string;
    status: boolean | number;
}

interface RefundReasonRow {
    id: number;
    reason: string;
    status: boolean | number;
}

interface AutomatedMessageRow {
    id: number;
    question?: string | null;
    message?: string | null;
    question_for?: string | null;
    status: boolean | number;
}

interface BusinessSettingsProps {
    activeTab?: string;
    tab?: string;
    settings?: Record<string, unknown>;
    currencies?: CurrencyRow[];
    timezones?: TimezoneOption[];
    logoUrl?: string;
    iconUrl?: string | null;
    paymentCounts?: { digital: number; offline: number };
    cancelReasons?: CancelReasonRow[];
    refundReasons?: RefundReasonRow[];
    automatedMessages?: AutomatedMessageRow[];
    priorityValues?: Record<string, string>;
    mapConfig?: {
        map_api_key?: string;
        map_id?: string;
    };
}

const COUNTRY_OPTIONS: Array<{ code: string; name: string }> = [
    { code: 'SG', name: 'Singapore' },
    { code: 'MY', name: 'Malaysia' },
    { code: 'ID', name: 'Indonesia' },
    { code: 'TH', name: 'Thailand' },
    { code: 'IN', name: 'India' },
    { code: 'BD', name: 'Bangladesh' },
    { code: 'AE', name: 'United Arab Emirates' },
    { code: 'GB', name: 'United Kingdom' },
    { code: 'US', name: 'United States' },
    { code: 'AU', name: 'Australia' },
];

const NAV_TABS: Array<{ key: TabKey; label: string }> = [
    { key: 'business', label: 'Business Information' },
    { key: 'payment', label: 'Payment' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'store', label: 'Store' },
    { key: 'order', label: 'Order' },
    { key: 'refund-settings', label: 'Refund' },
    { key: 'deliveryman', label: 'Deliveryman' },
    { key: 'customer', label: 'Customer' },
    { key: 'priority', label: 'Priority Setup' },
    { key: 'disbursement', label: 'Disbursement' },
    { key: 'automated-message', label: 'Automated Message' },
];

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

function jsonObj(obj: Record<string, unknown>, key: string): Record<string, unknown> {
    const raw = obj[key];
    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        return raw as Record<string, unknown>;
    }
    if (typeof raw === 'string' && raw.trim() !== '') {
        try {
            const parsed = JSON.parse(raw);
            return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
        } catch {
            return {};
        }
    }
    return {};
}

function extractError(err: unknown, fallback: string): string {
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

function TpsCard({
    icon,
    title,
    subtitle,
    aside,
    children,
    id,
}: {
    icon: ReactNode;
    title: string;
    subtitle?: string;
    aside?: ReactNode;
    children?: ReactNode;
    id?: string;
}) {
    return (
        <section id={id} className="mdb-card">
            <div className={`flex flex-wrap items-center justify-between gap-3 px-5 py-4 ${children ? 'border-b border-[#e9ecf1]' : ''}`}>
                <div className="flex min-w-0 items-center gap-3">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[9px] bg-[#107980]/10 text-[#107980]">
                        {icon}
                    </span>
                    <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold text-[#334257]">{title}</h2>
                        {subtitle && <p className="mt-0.5 text-xs text-[#7a879b]">{subtitle}</p>}
                    </div>
                </div>
                {aside && <div className="flex items-center gap-3">{aside}</div>}
            </div>
            {children && <div className="p-5">{children}</div>}
        </section>
    );
}

function ToggleRowBox({
    label,
    checked,
    onChange,
    statusLabel = 'Status',
    disabled = false,
}: {
    label?: string;
    checked: boolean;
    onChange: (next: boolean) => void | Promise<void>;
    statusLabel?: string;
    disabled?: boolean;
}) {
    return (
        <div>
            {label && <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">{label}</label>}
            <div
                className={`flex h-[44px] items-center justify-between rounded-[10px] border border-[#dce3ea] bg-white px-3.5 ${
                    disabled ? 'opacity-60' : ''
                }`}
            >
                <span className="truncate text-[13px] font-medium text-[#334257]">{statusLabel}</span>
                <StatusToggle
                    checked={checked}
                    label={label ?? statusLabel}
                    disabled={disabled}
                    onToggle={async (next) => {
                        await onChange(next);
                    }}
                />
            </div>
        </div>
    );
}

function StickySaveBar({ saving, onReset }: { saving: boolean; onReset: () => void }) {
    return (
        <div className="sticky bottom-3 z-20 flex justify-end">
            <div className="mdb-card flex flex-row items-center gap-3 px-4 py-3 shadow-[0_14px_28px_-14px_rgba(51,66,87,0.32)]">
                <button
                    type="button"
                    onClick={onReset}
                    className="inline-flex h-[40px] min-w-[116px] items-center justify-center gap-1.5 rounded-[10px] bg-[#f1f4f8] px-4 text-[13px] font-semibold text-[#334257] hover:bg-[#e4eaee]"
                >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                </button>
                <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex h-[40px] min-w-[156px] items-center justify-center gap-1.5 rounded-[10px] bg-[#107980] px-5 text-[13px] font-semibold text-white hover:bg-[#006161] disabled:opacity-50"
                >
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Save Information
                </button>
            </div>
        </div>
    );
}

export default function Business({
    activeTab,
    tab,
    settings = {},
    currencies = [],
    timezones = [],
    logoUrl = '/images/dawood-logo.webp',
    iconUrl = null,
    paymentCounts = { digital: 0, offline: 0 },
    cancelReasons = [],
    refundReasons = [],
    automatedMessages = [],
    priorityValues = {},
    mapConfig = {},
}: BusinessSettingsProps) {
    const page = usePage<SharedPageProps>();
    const toast = useToast();

    const initialTab: TabKey = useMemo(() => {
        const candidate = (activeTab ?? tab ?? 'business') as string;
        if (candidate === 'payment' || page.url.includes('/payment')) return 'payment';
        if (candidate === 'vendor' || page.url.includes('/vendor')) return 'vendor';
        if (candidate === 'store' || page.url.includes('/store')) return 'store';
        if (candidate === 'order' || page.url.includes('/order')) return 'order';
        if (candidate === 'refund-settings' || candidate === 'refund' || page.url.includes('/refund')) return 'refund-settings';
        if (candidate === 'deliveryman' || page.url.includes('/deliveryman')) return 'deliveryman';
        if (candidate === 'customer' || page.url.includes('/customer')) return 'customer';
        if (candidate === 'priority' || page.url.includes('/priority')) return 'priority';
        if (candidate === 'disbursement' || page.url.includes('/disbursement')) return 'disbursement';
        if (candidate === 'automated-message' || page.url.includes('/automated-message')) return 'automated-message';
        return 'business';
    }, [activeTab, tab, page.url]);

    const [currentTab, setCurrentTab] = useState<TabKey>(initialTab);
    const [saving, setSaving] = useState(false);

    // Maintenance Mode
    const maintRaw = jsonObj(settings, 'maintenance_mode_data');
    const [maintenanceMode, setMaintenanceMode] = useState(boolVal(settings, 'maintenance_mode', false));
    const [maintModalOpen, setMaintModalOpen] = useState(false);
    const [maintSurfaces, setMaintSurfaces] = useState<string[]>(
        Array.isArray(maintRaw.surfaces) ? (maintRaw.surfaces as string[]) : ['user_mobile_app', 'react_website'],
    );
    const [maintMessage, setMaintMessage] = useState(String(maintRaw.message ?? 'We are currently performing scheduled maintenance.'));
    const [maintStartDate, setMaintStartDate] = useState(String(maintRaw.start_date ?? ''));
    const [maintEndDate, setMaintEndDate] = useState(String(maintRaw.end_date ?? ''));

    // Tab 1: Business Information
    const defaultLoc = jsonObj(settings, 'default_location');
    const [businessName, setBusinessName] = useState(strVal(settings, 'business_name', 'DAWOOD PROVISION PTE LTD'));
    const [email, setEmail] = useState(strVal(settings, 'email_address', 'support@dawoodprovision.com'));
    const [phone, setPhone] = useState(strVal(settings, 'phone', '+65 6280 0137'));
    const [country, setCountry] = useState(strVal(settings, 'country', 'SG'));
    const [address, setAddress] = useState(strVal(settings, 'address', '137 Potong Pasir Ave 3, #01-146, Singapore 350137'));
    const [latitude, setLatitude] = useState(String(defaultLoc.lat ?? '1.3318'));
    const [longitude, setLongitude] = useState(String(defaultLoc.lng ?? '103.8673'));
    const [logoFile, setLogoFile] = useState<File | null>(null);
    const [logoPreview, setLogoPreview] = useState<string>(logoUrl);
    const [iconFile, setIconFile] = useState<File | null>(null);
    const [iconPreview, setIconPreview] = useState<string | null>(iconUrl);

    const [timezone, setTimezone] = useState(strVal(settings, 'timezone', 'Asia/Singapore'));
    const [timeformat, setTimeformat] = useState(strVal(settings, 'timeformat', '24'));
    const [distanceUnit, setDistanceUnit] = useState(strVal(settings, 'distance_unit', 'km'));
    const [weightUnit, setWeightUnit] = useState(strVal(settings, 'weight_unit', 'kg'));
    const [dimensionUnit, setDimensionUnit] = useState(strVal(settings, 'dimension_unit', 'cm'));
    const [currency, setCurrency] = useState(strVal(settings, 'currency', 'SGD'));
    const [currencyPos, setCurrencyPos] = useState(strVal(settings, 'currency_symbol_position', 'left'));
    const [digitDecimal, setDigitDecimal] = useState(strVal(settings, 'digit_after_decimal_point', '2'));
    const [subsModel, setSubsModel] = useState(boolVal(settings, 'subscription_business_model', false));
    const [commModel, setCommModel] = useState(boolVal(settings, 'commission_business_model', true));
    const [adminCommission, setAdminCommission] = useState(strVal(settings, 'admin_commission', '10'));
    const [deliveryChargeCommission, setDeliveryChargeCommission] = useState(strVal(settings, 'delivery_charge_comission', '15'));
    const [additionalChargeStatus, setAdditionalChargeStatus] = useState(boolVal(settings, 'additional_charge_status', false));
    const [additionalChargeName, setAdditionalChargeName] = useState(strVal(settings, 'additional_charge_name', 'Platform fee'));
    const [additionalCharge, setAdditionalCharge] = useState(strVal(settings, 'additional_charge', '0'));
    const [countryPicker, setCountryPicker] = useState(boolVal(settings, 'country_picker_status', true));
    const [paginationLimit, setPaginationLimit] = useState(strVal(settings, 'pagination_limit', '25'));
    const [footerText, setFooterText] = useState(strVal(settings, 'footer_text', 'Copyright © Dawood Provision Pte Ltd'));
    const [cookiesText, setCookiesText] = useState(strVal(settings, 'cookies_text', 'We use cookies to improve your shopping experience.'));

    // Tab 2: Payment
    const codObj = jsonObj(settings, 'cash_on_delivery');
    const digObj = jsonObj(settings, 'digital_payment');
    const [codEnabled, setCodEnabled] = useState(Number(codObj.status ?? 1) === 1);
    const [digitalEnabled, setDigitalEnabled] = useState(Number(digObj.status ?? 1) === 1);
    const [offlinePayEnabled, setOfflinePayEnabled] = useState(boolVal(settings, 'offline_payment_status', true));
    const [partialPayStatus, setPartialPayStatus] = useState(boolVal(settings, 'partial_payment_status', false));
    const initialPartialMethod = strVal(settings, 'partial_payment_method', 'cod');
    const [partialCod, setPartialCod] = useState(initialPartialMethod === 'cod' || initialPartialMethod === 'both');
    const [partialDigital, setPartialDigital] = useState(initialPartialMethod === 'digital_payment' || initialPartialMethod === 'both');

    // Tab 3: Vendor
    const [storeSelfReg, setStoreSelfReg] = useState(boolVal(settings, 'toggle_store_registration', true));
    const [vendorWebBuilder, setVendorWebBuilder] = useState(boolVal(settings, 'admin_website_builder_status', false));
    const [cashOverflowStore, setCashOverflowStore] = useState(boolVal(settings, 'cash_in_hand_overflow_store', true));
    const [maxCashStore, setMaxCashStore] = useState(strVal(settings, 'cash_in_hand_overflow_store_amount', '1000'));
    const [minPayStore, setMinPayStore] = useState(strVal(settings, 'min_amount_to_pay_store', '50'));

    // Tab 4: Store
    const approvalRaw = jsonObj(settings, 'product_approval_datas');
    const [canceledByStore, setCanceledByStore] = useState(boolVal(settings, 'canceled_by_store', true));
    const [productGallery, setProductGallery] = useState(boolVal(settings, 'product_gallery', true));
    const [accessAllProducts, setAccessAllProducts] = useState(boolVal(settings, 'access_all_products', false));
    const [storeReviewReply, setStoreReviewReply] = useState(boolVal(settings, 'store_review_reply', true));
    const [reviewSection, setReviewSection] = useState(boolVal(settings, 'review_section', true));
    const [verifiedBadge, setVerifiedBadge] = useState(boolVal(settings, 'verified_seller_badge', true));
    const [vendorLowStock, setVendorLowStock] = useState(boolVal(settings, 'vendor_can_set_low_stock', true));
    const [storeCategoryStatus, setStoreCategoryStatus] = useState(boolVal(settings, 'store_category_status', false));
    const [canVendorEditOrder, setCanVendorEditOrder] = useState(boolVal(settings, 'can_vendor_edit_order', true));
    const [productApproval, setProductApproval] = useState(boolVal(settings, 'product_approval', true));
    const [approveNewProduct, setApproveNewProduct] = useState(Number(approvalRaw.Add_new_product ?? 1) === 1);
    const [approvePriceUpdate, setApprovePriceUpdate] = useState(Number(approvalRaw.Update_product_price ?? 0) === 1);
    const [approveVarUpdate, setApproveVarUpdate] = useState(Number(approvalRaw.Update_product_variation ?? 0) === 1);
    const [approveDetailUpdate, setApproveDetailUpdate] = useState(Number(approvalRaw.Update_anything_in_product_details ?? 0) === 1);

    // Tab 5: Order + Cancel Reasons
    const extraPackRaw = jsonObj(settings, 'extra_packaging_data');
    const bundleModsRaw = jsonObj(settings, 'product_bundle_modules');
    const [homeDelivery, setHomeDelivery] = useState(boolVal(settings, 'home_delivery_status', true));
    const [takeaway, setTakeaway] = useState(boolVal(settings, 'takeaway_status', true));
    const [scheduleOrder, setScheduleOrder] = useState(boolVal(settings, 'schedule_order', true));
    const [slotDuration, setSlotDuration] = useState(strVal(settings, 'schedule_order_slot_duration', '30'));
    const [slotUnit, setSlotUnit] = useState(strVal(settings, 'schedule_order_slot_duration_time_format', 'min'));
    const [instantOrder, setInstantOrder] = useState(boolVal(settings, 'instant_order', true));
    const [rxOrderStatus, setRxOrderStatus] = useState(boolVal(settings, 'prescription_order_status', true) || boolVal(settings, 'place_order_by_prescription', true));
    const [repeatOrderStatus, setRepeatOrderStatus] = useState(boolVal(settings, 'repeat_order_status', true));
    const [bundleStatus, setBundleStatus] = useState(boolVal(settings, 'product_bundle_status', true));
    const [bundleMods, setBundleMods] = useState<Record<string, boolean>>({
        grocery: Number(bundleModsRaw.grocery ?? 1) === 1,
        ecommerce: Number(bundleModsRaw.ecommerce ?? 1) === 1,
        pharmacy: Number(bundleModsRaw.pharmacy ?? 0) === 1,
        food: Number(bundleModsRaw.food ?? 0) === 1,
    });
    const [adminOrderNotif, setAdminOrderNotif] = useState(boolVal(settings, 'admin_order_notification', true));
    const [notifType, setNotifType] = useState(strVal(settings, 'order_notification_type', 'manual'));
    const [extraPackStatus, setExtraPackStatus] = useState(boolVal(settings, 'extra_packaging_charge_status', false));
    const [extraPackMods, setExtraPackMods] = useState<Record<string, boolean>>({
        grocery: Number(extraPackRaw.grocery ?? 0) === 1,
        ecommerce: Number(extraPackRaw.ecommerce ?? 0) === 1,
        pharmacy: Number(extraPackRaw.pharmacy ?? 0) === 1,
        food: Number(extraPackRaw.food ?? 0) === 1,
    });
    const [monthlyOrderReminder, setMonthlyOrderReminder] = useState(boolVal(settings, 'monthly_order_reminder', true));
    const [repeatOrderOption, setRepeatOrderOption] = useState(boolVal(settings, 'repeat_order_option', true));
    const [orderDelivVerify, setOrderDelivVerify] = useState(boolVal(settings, 'order_delivery_verification', false));
    const [orderConfModel, setOrderConfModel] = useState(strVal(settings, 'order_confirmation_model', 'deliveryman'));
    const [minOrderAmt, setMinOrderAmt] = useState(strVal(settings, 'minimum_order_amount', '0'));

    const [newCancelReason, setNewCancelReason] = useState('');
    const [newCancelUserType, setNewCancelUserType] = useState('customer');
    const [cancelUserFilter, setCancelUserFilter] = useState('all');
    const [editingCancel, setEditingCancel] = useState<CancelReasonRow | null>(null);
    const [deleteCancelId, setDeleteCancelId] = useState<number | null>(null);

    // Tab 6: Refund
    const [refundActive, setRefundActive] = useState(boolVal(settings, 'refund_active_status', true));
    const [newRefundReason, setNewRefundReason] = useState('');
    const [refundSearch, setRefundSearch] = useState('');
    const [editingRefund, setEditingRefund] = useState<RefundReasonRow | null>(null);
    const [deleteRefundId, setDeleteRefundId] = useState<number | null>(null);

    // Tab 7: Deliveryman (Panel-Managed Only)
    const [dmSelfReg, setDmSelfReg] = useState(boolVal(settings, 'toggle_dm_registration', false));
    const [dmMaxOrders, setDmMaxOrders] = useState(strVal(settings, 'dm_maximum_orders', '5'));
    const [dmCanCancel, setDmCanCancel] = useState(boolVal(settings, 'canceled_by_deliveryman', false));
    const [dmTips, setDmTips] = useState(boolVal(settings, 'dm_tips_status', true));
    const [dmCashOverflow, setDmCashOverflow] = useState(boolVal(settings, 'cash_in_hand_overflow_delivery_man', true));
    const [dmMaxCash, setDmMaxCash] = useState(strVal(settings, 'dm_max_cash_in_hand', '500'));
    const [dmMinPay, setDmMinPay] = useState(strVal(settings, 'min_amount_to_pay_dm', '20'));

    // Tab 8: Customer
    const [guestCheckout, setGuestCheckout] = useState(boolVal(settings, 'guest_checkout_status', true));
    const [vegNonVeg, setVegNonVeg] = useState(boolVal(settings, 'toggle_veg_non_veg', true));
    const [rxRestockNotif, setRxRestockNotif] = useState(boolVal(settings, 'pharmacy_restock_notification_status', true));
    const [proMember, setProMember] = useState(boolVal(settings, 'pro_member_status', true));
    const [aiPersonalization, setAiPersonalization] = useState(boolVal(settings, 'customer_personalization_status', false));
    const [walletStatus, setWalletStatus] = useState(boolVal(settings, 'wallet_status', true));
    const [walletAddRefund, setWalletAddRefund] = useState(boolVal(settings, 'wallet_add_refund', true));
    const [addFundStatus, setAddFundStatus] = useState(boolVal(settings, 'add_fund_status', true));
    const [loyaltyStatus, setLoyaltyStatus] = useState(boolVal(settings, 'loyalty_point_status', true));
    const [loyaltyExchangeRate, setLoyaltyExchangeRate] = useState(strVal(settings, 'loyalty_point_exchange_rate', '100'));
    const [loyaltyEarnPct, setLoyaltyEarnPct] = useState(strVal(settings, 'loyalty_point_item_purchase_point', '1'));
    const [loyaltyMinConvert, setLoyaltyMinConvert] = useState(strVal(settings, 'loyalty_point_minimum_point', '100'));
    const [refStatus, setRefStatus] = useState(boolVal(settings, 'ref_earning_status', false));
    const [refEarningAmt, setRefEarningAmt] = useState(strVal(settings, 'ref_earning_exchange_rate', '0'));
    const [newCustDiscStatus, setNewCustDiscStatus] = useState(boolVal(settings, 'new_customer_discount_status', false));
    const [newCustDiscAmt, setNewCustDiscAmt] = useState(strVal(settings, 'new_customer_discount_amount', '0'));
    const [newCustDiscType, setNewCustDiscType] = useState(strVal(settings, 'new_customer_discount_amount_type', 'percentage'));
    const [newCustDiscValid, setNewCustDiscValid] = useState(strVal(settings, 'new_customer_discount_amount_validity', '0'));
    const [newCustDiscUnit, setNewCustDiscUnit] = useState(strVal(settings, 'new_customer_discount_validity_type', 'day'));

    // Tab 9: Priority Setup
    const [catDefault, setCatDefault] = useState(boolVal(settings, 'category_list_default_status', true));
    const [catSort, setCatSort] = useState(priorityValues['category_list_sort_by_general|general'] ?? 'order_count');
    const [popStoreDefault, setPopStoreDefault] = useState(boolVal(settings, 'popular_store_default_status', true));
    const [popStoreSort, setPopStoreSort] = useState(priorityValues['popular_store_sort_by_general|general'] ?? 'rating');
    const [bestItemDefault, setBestItemDefault] = useState(boolVal(settings, 'best_selling_item_default_status', true));
    const [bestItemSort, setBestItemSort] = useState(priorityValues['best_selling_item_sort_by_general|general'] ?? 'order_count');
    const [newStoreDefault, setNewStoreDefault] = useState(boolVal(settings, 'new_store_default_status', true));
    const [newStoreSort, setNewStoreSort] = useState(priorityValues['new_store_sort_by_general|general'] ?? 'latest');

    // Tab 10: Disbursement
    const [disbType, setDisbType] = useState(strVal(settings, 'disbursement_type', 'manual'));
    const [storeDisbPeriod, setStoreDisbPeriod] = useState(strVal(settings, 'store_disbursement_time_period', 'weekly'));
    const [storeDisbWeekStart, setStoreDisbWeekStart] = useState(strVal(settings, 'store_disbursement_week_start', 'monday'));
    const [storeDisbTime, setStoreDisbTime] = useState(strVal(settings, 'store_disbursement_create_time', '09:00'));
    const [storeDisbMin, setStoreDisbMin] = useState(strVal(settings, 'store_disbursement_min_amount', '50'));
    const [storeDisbWait, setStoreDisbWait] = useState(strVal(settings, 'store_disbursement_waiting_time', '3'));
    const [dmDisbPeriod, setDmDisbPeriod] = useState(strVal(settings, 'dm_disbursement_time_period', 'weekly'));
    const [dmDisbWeekStart, setDmDisbWeekStart] = useState(strVal(settings, 'dm_disbursement_week_start', 'monday'));
    const [dmDisbTime, setDmDisbTime] = useState(strVal(settings, 'dm_disbursement_create_time', '09:00'));
    const [dmDisbMin, setDmDisbMin] = useState(strVal(settings, 'dm_disbursement_min_amount', '20'));
    const [dmDisbWait, setDmDisbWait] = useState(strVal(settings, 'dm_disbursement_waiting_time', '2'));

    // Tab 11: Automated Message
    const [newAutoMsg, setNewAutoMsg] = useState('');
    const [autoMsgSearch, setAutoMsgSearch] = useState('');
    const [editingAutoMsg, setEditingAutoMsg] = useState<AutomatedMessageRow | null>(null);
    const [deleteAutoMsgId, setDeleteAutoMsgId] = useState<number | null>(null);

    const activeCurrencySymbol = currencies.find((c) => c.currency_code === currency)?.currency_symbol ?? 'S$';

    const switchTab = (next: TabKey) => {
        setCurrentTab(next);
        const path = next === 'business' ? '/admin/business-settings/business-setup' : `/admin/business-settings/business-setup/${next}`;
        window.history.replaceState({}, '', path);
    };

    const toggleMaintenanceDirect = async (next: boolean) => {
        if (next) {
            setMaintModalOpen(true);
            return;
        }
        try {
            await axios.post('/admin/business-settings/database/maintenance-mode', {
                enabled: false,
                surfaces: maintSurfaces,
                message: maintMessage,
            });
            setMaintenanceMode(false);
            toast.success('Maintenance mode disabled');
        } catch (err) {
            toast.error('Failed', extractError(err, 'Unable to update maintenance mode.'));
        }
    };

    const saveMaintenanceModal = async (e: FormEvent) => {
        e.preventDefault();
        try {
            await axios.post('/admin/business-settings/database/maintenance-mode', {
                enabled: true,
                surfaces: maintSurfaces,
                start_date: maintStartDate || null,
                end_date: maintEndDate || null,
                message: maintMessage,
            });
            setMaintenanceMode(true);
            setMaintModalOpen(false);
            toast.success('Maintenance mode activated');
        } catch (err) {
            toast.error('Failed', extractError(err, 'Unable to activate maintenance mode.'));
        }
    };

    const saveBusinessInfo = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const fd = new FormData();
            fd.append('business_name', businessName);
            fd.append('email_address', email);
            fd.append('phone', phone);
            fd.append('country', country);
            fd.append('address', address);
            fd.append('latitude', latitude);
            fd.append('longitude', longitude);
            fd.append('timezone', timezone);
            fd.append('timeformat', timeformat);
            fd.append('distance_unit', distanceUnit);
            fd.append('weight_unit', weightUnit);
            fd.append('dimension_unit', dimensionUnit);
            fd.append('currency', currency);
            fd.append('currency_symbol_position', currencyPos);
            fd.append('digit_after_decimal_point', digitDecimal || '2');
            fd.append('subscription_business_model', subsModel ? '1' : '0');
            fd.append('commission_business_model', commModel ? '1' : '0');
            fd.append('admin_commission', adminCommission || '0');
            fd.append('delivery_charge_comission', deliveryChargeCommission || '0');
            fd.append('additional_charge_status', additionalChargeStatus ? '1' : '0');
            fd.append('additional_charge_name', additionalChargeName);
            fd.append('additional_charge', additionalCharge || '0');
            fd.append('country_picker_status', countryPicker ? '1' : '0');
            fd.append('pagination_limit', paginationLimit || '25');
            fd.append('footer_text', footerText);
            fd.append('cookies_text', cookiesText);
            if (logoFile) fd.append('logo', logoFile);
            if (iconFile) fd.append('icon', iconFile);

            await axios.post('/admin/business-settings/business-setup', fd, {
                headers: { 'Content-Type': 'multipart/form-data' },
            });
            toast.success('Business settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save business settings.'));
        } finally {
            setSaving(false);
        }
    };

    const savePayment = async (e: FormEvent) => {
        e.preventDefault();
        if (!codEnabled && !digitalEnabled && !offlinePayEnabled) {
            toast.error('Select at least one payment option');
            return;
        }
        setSaving(true);
        try {
            const method = partialCod && partialDigital ? 'both' : partialDigital ? 'digital_payment' : 'cod';
            await axios.post('/admin/business-settings/business-setup/payment-update', {
                cash_on_delivery: codEnabled ? 1 : 0,
                digital_payment: digitalEnabled ? 1 : 0,
                offline_payment_status: offlinePayEnabled ? 1 : 0,
                partial_payment_status: partialPayStatus ? 1 : 0,
                partial_payment_method: method,
            });
            toast.success('Payment settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save payment settings.'));
        } finally {
            setSaving(false);
        }
    };

    const saveVendor = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/vendor-update', {
                toggle_store_registration: storeSelfReg ? 1 : 0,
                admin_website_builder_status: vendorWebBuilder ? 1 : 0,
                cash_in_hand_overflow_store: cashOverflowStore ? 1 : 0,
                cash_in_hand_overflow_store_amount: Number(maxCashStore || 0),
                min_amount_to_pay_store: Number(minPayStore || 0),
            });
            toast.success('Vendor settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save vendor settings.'));
        } finally {
            setSaving(false);
        }
    };

    const saveStore = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/store-update', {
                canceled_by_store: canceledByStore ? 1 : 0,
                product_gallery: productGallery ? 1 : 0,
                access_all_products: accessAllProducts ? 1 : 0,
                store_review_reply: storeReviewReply ? 1 : 0,
                review_section: reviewSection ? 1 : 0,
                verified_seller_badge: verifiedBadge ? 1 : 0,
                vendor_can_set_low_stock: vendorLowStock ? 1 : 0,
                store_category_status: storeCategoryStatus ? 1 : 0,
                can_vendor_edit_order: canVendorEditOrder ? 1 : 0,
                product_approval: productApproval ? 1 : 0,
                product_approval_datas: {
                    Add_new_product: approveNewProduct ? 1 : 0,
                    Update_product_price: approvePriceUpdate ? 1 : 0,
                    Update_product_variation: approveVarUpdate ? 1 : 0,
                    Update_anything_in_product_details: approveDetailUpdate ? 1 : 0,
                },
            });
            toast.success('Store settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save store settings.'));
        } finally {
            setSaving(false);
        }
    };

    const saveOrder = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/order-update', {
                home_delivery_status: homeDelivery ? 1 : 0,
                takeaway_status: takeaway ? 1 : 0,
                schedule_order: scheduleOrder ? 1 : 0,
                schedule_order_slot_duration: Number(slotDuration || 30),
                schedule_order_slot_duration_time_format: slotUnit,
                instant_order: instantOrder ? 1 : 0,
                prescription_order_status: rxOrderStatus ? 1 : 0,
                place_order_by_prescription: rxOrderStatus ? 1 : 0,
                repeat_order_status: repeatOrderStatus ? 1 : 0,
                product_bundle_status: bundleStatus ? 1 : 0,
                product_bundle_modules: Object.fromEntries(Object.entries(bundleMods).map(([k, v]) => [k, v ? 1 : 0])),
                admin_order_notification: adminOrderNotif ? 1 : 0,
                order_notification_type: notifType,
                extra_packaging_charge_status: extraPackStatus ? 1 : 0,
                extra_packaging_data: Object.fromEntries(Object.entries(extraPackMods).map(([k, v]) => [k, v ? 1 : 0])),
                monthly_order_reminder: monthlyOrderReminder ? 1 : 0,
                repeat_order_option: repeatOrderOption ? 1 : 0,
                order_delivery_verification: orderDelivVerify ? 1 : 0,
                order_confirmation_model: orderConfModel,
                minimum_order_amount: Number(minOrderAmt || 0),
            });
            toast.success('Order settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save order settings.'));
        } finally {
            setSaving(false);
        }
    };

    const saveDm = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/dm-update', {
                toggle_dm_registration: dmSelfReg ? 1 : 0,
                dm_maximum_orders: Number(dmMaxOrders || 1),
                canceled_by_deliveryman: dmCanCancel ? 1 : 0,
                dm_tips_status: dmTips ? 1 : 0,
                cash_in_hand_overflow_delivery_man: dmCashOverflow ? 1 : 0,
                dm_max_cash_in_hand: Number(dmMaxCash || 0),
                min_amount_to_pay_dm: Number(dmMinPay || 0),
            });
            toast.success('Deliveryman settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save deliveryman settings.'));
        } finally {
            setSaving(false);
        }
    };

    const saveCustomer = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/customer-update', {
                guest_checkout_status: guestCheckout ? 1 : 0,
                toggle_veg_non_veg: vegNonVeg ? 1 : 0,
                pharmacy_restock_notification_status: rxRestockNotif ? 1 : 0,
                pro_member_status: proMember ? 1 : 0,
                customer_personalization_status: aiPersonalization ? 1 : 0,
                wallet_status: walletStatus ? 1 : 0,
                wallet_add_refund: walletAddRefund ? 1 : 0,
                add_fund_status: addFundStatus ? 1 : 0,
                loyalty_point_status: loyaltyStatus ? 1 : 0,
                loyalty_point_exchange_rate: Number(loyaltyExchangeRate || 0),
                loyalty_point_item_purchase_point: Number(loyaltyEarnPct || 0),
                loyalty_point_minimum_point: Number(loyaltyMinConvert || 0),
                ref_earning_status: refStatus ? 1 : 0,
                ref_earning_exchange_rate: Number(refEarningAmt || 0),
                new_customer_discount_status: newCustDiscStatus ? 1 : 0,
                new_customer_discount_amount: Number(newCustDiscAmt || 0),
                new_customer_discount_amount_type: newCustDiscType,
                new_customer_discount_amount_validity: Number(newCustDiscValid || 0),
                new_customer_discount_validity_type: newCustDiscUnit,
            });
            toast.success('Customer settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save customer settings.'));
        } finally {
            setSaving(false);
        }
    };

    const savePriority = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/priority-update', {
                category_list_default_status: catDefault ? 1 : 0,
                popular_store_default_status: popStoreDefault ? 1 : 0,
                best_selling_item_default_status: bestItemDefault ? 1 : 0,
                new_store_default_status: newStoreDefault ? 1 : 0,
                priorities: [
                    { name: 'category_list_sort_by_general', type: 'general', value: catSort },
                    { name: 'popular_store_sort_by_general', type: 'general', value: popStoreSort },
                    { name: 'best_selling_item_sort_by_general', type: 'general', value: bestItemSort },
                    { name: 'new_store_sort_by_general', type: 'general', value: newStoreSort },
                ],
            });
            toast.success('Priority settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save priority settings.'));
        } finally {
            setSaving(false);
        }
    };

    const saveDisbursement = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            await axios.post('/admin/business-settings/business-setup/disbursement-update', {
                disbursement_type: disbType,
                store_disbursement_time_period: storeDisbPeriod,
                store_disbursement_week_start: storeDisbWeekStart,
                store_disbursement_create_time: storeDisbTime,
                store_disbursement_min_amount: Number(storeDisbMin || 0),
                store_disbursement_waiting_time: Number(storeDisbWait || 0),
                dm_disbursement_time_period: dmDisbPeriod,
                dm_disbursement_week_start: dmDisbWeekStart,
                dm_disbursement_create_time: dmDisbTime,
                dm_disbursement_min_amount: Number(dmDisbMin || 0),
                dm_disbursement_waiting_time: Number(dmDisbWait || 0),
            });
            toast.success('Disbursement settings saved');
            router.reload();
        } catch (err) {
            toast.error('Save failed', extractError(err, 'Unable to save disbursement settings.'));
        } finally {
            setSaving(false);
        }
    };

    const handleLogoPick = (file: File | undefined) => {
        if (!file) return;
        setLogoFile(file);
        setLogoPreview(URL.createObjectURL(file));
    };

    const handleIconPick = (file: File | undefined) => {
        if (!file) return;
        setIconFile(file);
        setIconPreview(URL.createObjectURL(file));
    };

    const filteredCancelReasons = cancelReasons.filter(
        (r) => cancelUserFilter === 'all' || r.user_type === cancelUserFilter,
    );

    const filteredRefundReasons = refundReasons.filter((r) =>
        refundSearch.trim() === '' ? true : r.reason.toLowerCase().includes(refundSearch.toLowerCase()),
    );

    const filteredAutoMessages = automatedMessages.filter((m) => {
        const text = (m.question || m.message || '').toLowerCase();
        return autoMsgSearch.trim() === '' ? true : text.includes(autoMsgSearch.toLowerCase());
    });

    const partialWarning =
        partialPayStatus && ((partialCod && !codEnabled) || (partialDigital && !digitalEnabled));

    return (
        <AdminShell
            title="Business Settings"
            pageIcon={<Building2 className="h-5 w-5" />}
            actions={
                <Link
                    href="/admin/business-settings/offline-payment"
                    className="inline-flex h-[36px] items-center gap-1.5 rounded-[10px] border border-[#dce3ea] bg-white px-3.5 text-xs font-semibold text-[#334257] hover:bg-[#f7f9fb]"
                >
                    <CreditCard className="h-3.5 w-3.5 text-[#107980]" />
                    Offline Payment Methods ({paymentCounts.offline})
                </Link>
            }
        >
            <Head title="Business Settings" />

            {/* Breadcrumb Trail (matches Adminv4.3) */}
            <nav aria-label="Breadcrumb" className="-mt-2 flex items-center gap-1.5 text-xs text-[#7a879b]">
                <Link href="/admin" className="hover:text-[#107980]">
                    Dashboard
                </Link>
                <span>›</span>
                <span>Settings</span>
                <span>›</span>
                <span>Business setup</span>
                <span>›</span>
                <span className="font-semibold text-[#334257]">Business settings</span>
            </nav>

            {/* Horizontal Pill Sub-Nav Scroller (11 Tabs matching nav-menu.blade.php) */}
            <div className="mdb-card p-1.5">
                <div className="flex items-center gap-1.5 overflow-x-auto">
                    {NAV_TABS.map((t) => {
                        const active = currentTab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                onClick={() => switchTab(t.key)}
                                className={`flex-none whitespace-nowrap rounded-[9px] px-3.5 py-2 text-[13px] transition ${
                                    active
                                        ? 'bg-[#e3f1f2] font-semibold text-[#006161]'
                                        : 'font-medium text-[#7a879b] hover:bg-[#f7f9fb] hover:text-[#334257]'
                                }`}
                            >
                                {t.label}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* ================= TAB 1: BUSINESS INFORMATION ================= */}
            {currentTab === 'business' && (
                <form onSubmit={saveBusinessInfo} className="space-y-4">
                    {/* Maintenance Mode Bar */}
                    <TpsCard
                        id="maintenance_mode_section"
                        icon={<Wrench className="h-[18px] w-[18px]" />}
                        title="Maintenance mode"
                        subtitle="Turn on the maintenance mode will temporarily deactivate your selected systems as of your chosen date and time."
                        aside={
                            <div className="flex items-center gap-4 rounded-[10px] border border-[#dce3ea] bg-white px-4 py-2">
                                <span className="text-[13px] font-medium text-[#334257]">Maintenance Mode</span>
                                <StatusToggle
                                    checked={maintenanceMode}
                                    label="Maintenance Mode"
                                    onToggle={toggleMaintenanceDirect}
                                />
                            </div>
                        }
                    />

                    {/* Basic Information (8 cols form+map | 4 cols Logo & Favicon uploads) */}
                    <TpsCard
                        id="basic_information_section"
                        icon={<Store className="h-[18px] w-[18px]" />}
                        title="Basic information"
                        subtitle="The name, contact details and address customers see for your business."
                    >
                        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                            <div className="space-y-4 lg:col-span-8">
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <div>
                                        <label htmlFor="business_name" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Business name <span className="text-[#e5484d]">*</span>
                                        </label>
                                        <input
                                            id="business_name"
                                            type="text"
                                            required
                                            value={businessName}
                                            onChange={(e) => setBusinessName(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm text-[#334257] focus:border-[#107980] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="email_address" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Email <span className="text-[#e5484d]">*</span>
                                        </label>
                                        <input
                                            id="email_address"
                                            type="email"
                                            required
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm text-[#334257] focus:border-[#107980] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="phone" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Phone <span className="text-[#e5484d]">*</span>
                                        </label>
                                        <input
                                            id="phone"
                                            type="tel"
                                            required
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            placeholder="Ex: +65 6280 0137"
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm text-[#334257] focus:border-[#107980] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="country" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Country <span className="text-[#e5484d]">*</span>
                                        </label>
                                        <select
                                            id="country"
                                            value={country}
                                            onChange={(e) => setCountry(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm text-[#334257] focus:border-[#107980] focus:outline-none"
                                        >
                                            {COUNTRY_OPTIONS.map((c) => (
                                                <option key={c.code} value={c.code}>
                                                    {c.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="address" className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-[#334257]">
                                        Address <span className="text-[#e5484d]">*</span>
                                        <Info className="h-3.5 w-3.5 text-[#7a879b]" />
                                    </label>
                                    <textarea
                                        id="address"
                                        rows={2}
                                        required
                                        value={address}
                                        onChange={(e) => setAddress(e.target.value)}
                                        className="w-full rounded-[10px] border border-[#dce3ea] px-3.5 py-2.5 text-sm text-[#334257] focus:border-[#107980] focus:outline-none"
                                    />
                                </div>

                                {/* Map Preview & Pin Picker */}
                                <LocationMapPicker
                                    latitude={latitude}
                                    longitude={longitude}
                                    mapApiKey={mapConfig.map_api_key ?? ''}
                                    mapId={mapConfig.map_id ?? ''}
                                    onChange={(lat, lng, label) => {
                                        setLatitude(lat);
                                        setLongitude(lng);
                                        if (label) setAddress(label);
                                    }}
                                />
                            </div>

                            {/* Right Upload Logo (3:1) & Favicon (1:1) */}
                            <div className="space-y-4 lg:col-span-4">
                                <div className="rounded-[12px] bg-[#f7f9fb] p-5">
                                    <h3 className="text-sm font-semibold text-[#334257]">
                                        Upload logo <span className="text-[#e5484d]">*</span>
                                    </h3>
                                    <p className="mt-0.5 text-xs text-[#7a879b]">Upload your business logo</p>
                                    <label className="mt-3 flex h-[120px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-[#cbd5e1] bg-white p-3 transition hover:border-[#107980]">
                                        {logoPreview ? (
                                            <img src={logoPreview} alt="Business logo" className="max-h-full max-w-full object-contain" />
                                        ) : (
                                            <ImagePlus className="h-7 w-7 text-[#7a879b]" />
                                        )}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => handleLogoPick(e.target.files?.[0])}
                                        />
                                    </label>
                                    <p className="mt-2 text-center text-[11px] text-[#7a879b]">
                                        JPEG, JPG, PNG, GIF, WEBP. Less Than 2MB (3:1)
                                    </p>
                                </div>

                                <div className="rounded-[12px] bg-[#f7f9fb] p-5">
                                    <h3 className="text-sm font-semibold text-[#334257]">
                                        Favicon <span className="text-[#e5484d]">*</span>
                                    </h3>
                                    <p className="mt-0.5 text-xs text-[#7a879b]">Upload your website favicon</p>
                                    <label className="mx-auto mt-3 flex h-[112px] w-[112px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[10px] border border-dashed border-[#cbd5e1] bg-white p-2 transition hover:border-[#107980]">
                                        {iconPreview ? (
                                            <img src={iconPreview} alt="Favicon" className="h-full w-full object-contain" />
                                        ) : (
                                            <ImagePlus className="h-6 w-6 text-[#7a879b]" />
                                        )}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => handleIconPick(e.target.files?.[0])}
                                        />
                                    </label>
                                    <p className="mt-2 text-center text-[11px] text-[#7a879b]">
                                        JPEG, JPG, PNG, GIF, WEBP. Less Than 2MB (1:1)
                                    </p>
                                </div>
                            </div>
                        </div>

                        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#e3f1f2]/55 px-3.5 py-2.5 text-xs text-[#4f5a54]">
                            <Lightbulb className="h-4 w-4 shrink-0 text-[#107980]" />
                            <span>
                                For the address setup you can simply click the map to pick the perfect value:{' '}
                                <strong className="text-[#334257]">Latitude &amp; longitude</strong>.
                            </span>
                        </div>
                    </TpsCard>

                    {/* Time Setup */}
                    <TpsCard
                        icon={<Clock className="h-[18px] w-[18px]" />}
                        title="Time setup"
                        subtitle="The time zone and clock format every date in the panel and apps uses."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label htmlFor="timezone" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Time zone <span className="text-[#e5484d]">*</span>
                                </label>
                                <select
                                    id="timezone"
                                    value={timezone}
                                    onChange={(e) => setTimezone(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm text-[#334257] focus:border-[#107980] focus:outline-none"
                                >
                                    {(timezones.length > 0
                                        ? timezones
                                        : [{ value: 'Asia/Singapore', label: '(GMT+08:00) Asia/Singapore' }]
                                    ).map((tz) => (
                                        <option key={tz.value} value={tz.value}>
                                            {tz.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <span className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Time format <span className="text-[#e5484d]">*</span>
                                </span>
                                <div className="grid h-[42px] grid-cols-2 gap-3 rounded-[10px] border border-[#dce3ea] bg-white px-3.5">
                                    {[
                                        { v: '12', label: '12 hours' },
                                        { v: '24', label: '24 hours' },
                                    ].map((opt) => (
                                        <label key={opt.v} className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                            <input
                                                type="radio"
                                                name="timeformat"
                                                checked={timeformat === opt.v}
                                                onChange={() => setTimeformat(opt.v)}
                                                className="text-[#107980] focus:ring-[#107980]"
                                            />
                                            {opt.label}
                                        </label>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </TpsCard>

                    {/* Measurement Units */}
                    <TpsCard
                        icon={<Ruler className="h-[18px] w-[18px]" />}
                        title="Measurement units"
                        subtitle="The units every rate, coverage area, weight class and dimension class is read in."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="distance_unit" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Distance unit <span className="text-[#e5484d]">*</span>
                                </label>
                                <select
                                    id="distance_unit"
                                    value={distanceUnit}
                                    onChange={(e) => setDistanceUnit(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                >
                                    <option value="km">Kilometre (km)</option>
                                    <option value="mi">Mile (mi)</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="weight_unit" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Weight unit <span className="text-[#e5484d]">*</span>
                                </label>
                                <select
                                    id="weight_unit"
                                    value={weightUnit}
                                    onChange={(e) => setWeightUnit(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                >
                                    <option value="kg">Kilogram (kg)</option>
                                    <option value="lb">Pound (lb)</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor="dimension_unit" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Dimension unit <span className="text-[#e5484d]">*</span>
                                </label>
                                <select
                                    id="dimension_unit"
                                    value={dimensionUnit}
                                    onChange={(e) => setDimensionUnit(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                >
                                    <option value="cm">Centimetre (cm)</option>
                                    <option value="in">Inch (in)</option>
                                </select>
                            </div>
                        </div>
                        <div className="mt-4 flex items-center gap-2 rounded-lg bg-[#f7f9fb] px-3.5 py-2.5 text-xs text-[#7a879b]">
                            <Lightbulb className="h-4 w-4 shrink-0 text-[#e8a33d]" />
                            Rates, coverage areas, weight classes and dimension classes are stored as typed; changing a unit updates interpretation across the platform.
                        </div>
                    </TpsCard>

                    {/* Currency Setup */}
                    <TpsCard
                        icon={<Coins className="h-[18px] w-[18px]" />}
                        title="Currency setup"
                        subtitle="How prices are shown everywhere: the currency, which side its symbol sits on and how many decimals to print."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <div>
                                <label htmlFor="currency" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Currency symbol
                                </label>
                                <select
                                    id="currency"
                                    value={currency}
                                    onChange={(e) => setCurrency(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                >
                                    {currencies.length > 0 ? (
                                        currencies.map((c) => (
                                            <option key={c.id} value={c.currency_code}>
                                                {c.currency_code} ({c.currency_symbol})
                                            </option>
                                        ))
                                    ) : (
                                        <option value="SGD">SGD (S$)</option>
                                    )}
                                </select>
                            </div>
                            <div>
                                <span className="mb-1.5 block text-[13px] font-medium text-[#334257]">Currency position</span>
                                <div className="grid h-[42px] grid-cols-2 gap-3 rounded-[10px] border border-[#dce3ea] bg-white px-3.5">
                                    {[
                                        { v: 'left', label: `(${activeCurrencySymbol}) Left` },
                                        { v: 'right', label: `(${activeCurrencySymbol}) Right` },
                                    ].map((opt) => (
                                        <label key={opt.v} className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                            <input
                                                type="radio"
                                                name="currency_pos"
                                                checked={currencyPos === opt.v}
                                                onChange={() => setCurrencyPos(opt.v)}
                                                className="text-[#107980]"
                                            />
                                            {opt.label}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label htmlFor="digit_decimal" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Digit after decimal point
                                </label>
                                <input
                                    id="digit_decimal"
                                    type="number"
                                    min={0}
                                    max={4}
                                    value={digitDecimal}
                                    onChange={(e) => setDigitDecimal(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                />
                            </div>
                        </div>
                    </TpsCard>

                    {/* Business Model Setup */}
                    <TpsCard
                        icon={<Briefcase className="h-[18px] w-[18px]" />}
                        title="Business model setup"
                        subtitle="How you earn from stores: a subscription, a commission on each order, or both."
                    >
                        <div className="mb-4 grid grid-cols-1 gap-4 rounded-[12px] border border-[#e9ecf1] bg-white p-4 md:grid-cols-2">
                            <label className="flex cursor-pointer items-start gap-3">
                                <input
                                    type="checkbox"
                                    checked={subsModel}
                                    onChange={(e) => setSubsModel(e.target.checked)}
                                    className="mt-1 h-4 w-4 rounded border-[#dce3ea] text-[#107980]"
                                />
                                <div>
                                    <p className="font-semibold text-[#334257]">Subscription</p>
                                    <p className="mt-1 rounded-lg bg-[#e8a33d]/10 px-2.5 py-1.5 text-xs text-[#4f5a54]">
                                        To activate subscription-based billing, configure{' '}
                                        <Link href="/admin/business-settings/subscription/subscription-package" className="font-semibold text-[#107980] underline">
                                            Subscription packages
                                        </Link>
                                        .
                                    </p>
                                </div>
                            </label>
                            <label className="flex cursor-pointer items-start gap-3">
                                <input
                                    type="checkbox"
                                    checked={commModel}
                                    onChange={(e) => setCommModel(e.target.checked)}
                                    className="mt-1 h-4 w-4 rounded border-[#dce3ea] text-[#107980]"
                                />
                                <div>
                                    <p className="font-semibold text-[#334257]">Commission</p>
                                    <p className="mt-1 rounded-lg bg-[#e3f1f2]/55 px-2.5 py-1.5 text-xs text-[#4f5a54]">
                                        Override per-store commission rates in Store list &gt; Store details &gt; Business plan.
                                    </p>
                                </div>
                            </label>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label htmlFor="admin_commission" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Default commission rate on order (%) <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    id="admin_commission"
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.01"
                                    required
                                    value={adminCommission}
                                    onChange={(e) => setAdminCommission(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                />
                            </div>
                            <div>
                                <label htmlFor="dm_comm" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Commission rate on delivery charge (%) <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    id="dm_comm"
                                    type="number"
                                    min={0}
                                    max={100}
                                    step="0.01"
                                    required
                                    value={deliveryChargeCommission}
                                    onChange={(e) => setDeliveryChargeCommission(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                />
                            </div>
                        </div>
                    </TpsCard>

                    {/* Additional Charge Setup */}
                    <TpsCard
                        icon={<Receipt className="h-[18px] w-[18px]" />}
                        title="Additional charge setup"
                        subtitle="An extra fee added to every order and paid to you."
                        aside={<ToggleRowBox checked={additionalChargeStatus} onChange={setAdditionalChargeStatus} />}
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label htmlFor="add_charge_name" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Additional charge name <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    id="add_charge_name"
                                    type="text"
                                    maxLength={50}
                                    disabled={!additionalChargeStatus}
                                    value={additionalChargeName}
                                    onChange={(e) => setAdditionalChargeName(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm disabled:bg-[#f7f9fb]"
                                />
                                <span className="mt-1 block text-right text-[11px] text-[#7a879b]">
                                    {additionalChargeName.length}/50
                                </span>
                            </div>
                            <div>
                                <label htmlFor="add_charge_val" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Charge amount ({activeCurrencySymbol}) <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    id="add_charge_val"
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    disabled={!additionalChargeStatus}
                                    value={additionalCharge}
                                    onChange={(e) => setAdditionalCharge(e.target.value)}
                                    className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm disabled:bg-[#f7f9fb]"
                                />
                            </div>
                        </div>
                        <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#e3f1f2]/55 px-3.5 py-2 text-xs text-[#4f5a54]">
                            <Lightbulb className="h-4 w-4 shrink-0 text-[#107980]" />
                            Only admin receives the additional charge amount paid by the customer.
                        </div>
                    </TpsCard>

                    {/* Others Setup + Copyright & Cookies */}
                    <TpsCard
                        icon={<Globe className="h-[18px] w-[18px]" />}
                        title="Others setup"
                        subtitle="Country picker visibility & pagination density."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <ToggleRowBox label="Country picker" checked={countryPicker} onChange={setCountryPicker} />
                            <div>
                                <label htmlFor="pagination_limit" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Table Pagination Limit
                                </label>
                                <input
                                    id="pagination_limit"
                                    type="number"
                                    min={5}
                                    max={100}
                                    value={paginationLimit}
                                    onChange={(e) => setPaginationLimit(e.target.value)}
                                    className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                />
                            </div>
                        </div>
                    </TpsCard>

                    <TpsCard
                        icon={<FileText className="h-[18px] w-[18px]" />}
                        title="Copyright & cookies text"
                        subtitle="The copyright line in the footer and the notice shown in the cookie banner."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <div>
                                <label htmlFor="footer_text" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Copyright text
                                </label>
                                <textarea
                                    id="footer_text"
                                    rows={3}
                                    maxLength={100}
                                    value={footerText}
                                    onChange={(e) => setFooterText(e.target.value)}
                                    className="w-full rounded-[10px] border border-[#dce3ea] px-3.5 py-2 text-sm"
                                />
                                <span className="mt-1 block text-right text-[11px] text-[#7a879b]">{footerText.length}/100</span>
                            </div>
                            <div>
                                <label htmlFor="cookies_text" className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Cookies text
                                </label>
                                <textarea
                                    id="cookies_text"
                                    rows={3}
                                    maxLength={100}
                                    value={cookiesText}
                                    onChange={(e) => setCookiesText(e.target.value)}
                                    className="w-full rounded-[10px] border border-[#dce3ea] px-3.5 py-2 text-sm"
                                />
                                <span className="mt-1 block text-right text-[11px] text-[#7a879b]">{cookiesText.length}/100</span>
                            </div>
                        </div>
                    </TpsCard>

                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 2: PAYMENT ================= */}
            {currentTab === 'payment' && (
                <form onSubmit={savePayment} className="space-y-4">
                    <TpsCard
                        icon={<Coins className="h-[18px] w-[18px]" />}
                        title="Payment options"
                        subtitle="The ways customers can pay at checkout. Keep at least one turned on."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#dce3ea] bg-white p-4">
                                <input
                                    type="checkbox"
                                    checked={codEnabled}
                                    onChange={(e) => setCodEnabled(e.target.checked)}
                                    className="h-4 w-4 rounded text-[#107980]"
                                />
                                <span className="text-sm font-medium text-[#334257]">Cash on delivery</span>
                            </label>
                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[#dce3ea] bg-white p-4">
                                <span className="flex items-center gap-3 text-sm font-medium text-[#334257]">
                                    <input
                                        type="checkbox"
                                        checked={digitalEnabled}
                                        onChange={(e) => setDigitalEnabled(e.target.checked)}
                                        className="h-4 w-4 rounded text-[#107980]"
                                    />
                                    Digital payment
                                </span>
                                {paymentCounts.digital === 0 && <AlertTriangle className="h-4 w-4 text-[#e8a33d]" />}
                            </label>
                            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-[10px] border border-[#dce3ea] bg-white p-4">
                                <span className="flex items-center gap-3 text-sm font-medium text-[#334257]">
                                    <input
                                        type="checkbox"
                                        checked={offlinePayEnabled}
                                        onChange={(e) => setOfflinePayEnabled(e.target.checked)}
                                        className="h-4 w-4 rounded text-[#107980]"
                                    />
                                    Offline payment
                                </span>
                                {paymentCounts.offline === 0 && <AlertTriangle className="h-4 w-4 text-[#e8a33d]" />}
                            </label>
                        </div>
                    </TpsCard>

                    <TpsCard
                        icon={<Wallet className="h-[18px] w-[18px]" />}
                        title="Combined payment"
                        subtitle="Enables customers to partially pay with wallet balance and complete payment via another method."
                        aside={<ToggleRowBox checked={partialPayStatus} onChange={setPartialPayStatus} />}
                    >
                        <div className="mb-4 rounded-lg bg-[#e8a33d]/10 px-4 py-3 text-xs text-[#334257]">
                            <p className="font-semibold">To enable this feature:</p>
                            <ul className="mt-1 list-disc pl-5">
                                <li>Customer wallet must be active in Customer settings</li>
                                <li>At least one payment method must be enabled above</li>
                            </ul>
                        </div>
                        <span className="mb-2 block text-[13px] font-medium text-[#334257]">
                            Available options to pay the remaining bill <span className="text-[#e5484d]">*</span>
                        </span>
                        <div className="flex flex-wrap gap-6">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                <input
                                    type="checkbox"
                                    checked={partialCod}
                                    onChange={(e) => setPartialCod(e.target.checked)}
                                    className="h-4 w-4 rounded text-[#107980]"
                                />
                                Cash on Delivery (COD)
                            </label>
                            <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                <input
                                    type="checkbox"
                                    checked={partialDigital}
                                    onChange={(e) => setPartialDigital(e.target.checked)}
                                    className="h-4 w-4 rounded text-[#107980]"
                                />
                                Digital payment
                            </label>
                        </div>
                        {partialWarning && (
                            <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#e5484d]/10 px-3.5 py-2.5 text-xs text-[#cb2020]">
                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                Turn on the matching Payment options above before customers can pay the remainder with them.
                            </div>
                        )}
                    </TpsCard>

                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 3: VENDOR ================= */}
            {currentTab === 'vendor' && (
                <form onSubmit={saveVendor} className="space-y-4">
                    <TpsCard
                        icon={<UserPlus className="h-[18px] w-[18px]" />}
                        title="Vendor self registration"
                        subtitle="Enable this option to allow vendors to register themselves on the platform."
                        aside={<ToggleRowBox checked={storeSelfReg} onChange={setStoreSelfReg} />}
                    />
                    <TpsCard
                        icon={<Globe className="h-[18px] w-[18px]" />}
                        title="Vendor website builder"
                        subtitle="Allow stores to customize and publish their own storefront landing builder."
                        aside={<ToggleRowBox checked={vendorWebBuilder} onChange={setVendorWebBuilder} />}
                    />
                    <TpsCard
                        icon={<Coins className="h-[18px] w-[18px]" />}
                        title="Cash in Hand Controls"
                        subtitle="Setup your cash collection limits for vendor settlements."
                    >
                        <div className="grid grid-cols-1 gap-4 rounded-[12px] bg-[#f7f9fb] p-4 md:grid-cols-3">
                            <ToggleRowBox
                                label="Suspend on cash in hand overflow"
                                checked={cashOverflowStore}
                                onChange={setCashOverflowStore}
                            />
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Cash in hand max amount ({activeCurrencySymbol})
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    readOnly={!cashOverflowStore}
                                    value={maxCashStore}
                                    onChange={(e) => setMaxCashStore(e.target.value)}
                                    className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3.5 text-sm read-only:bg-[#f1f4f8]"
                                />
                                <p className="mt-1 text-xs text-[#107980]">Amount must be greater than minimum payable amount.</p>
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Minimum payable amount ({activeCurrencySymbol})
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    readOnly={!cashOverflowStore}
                                    value={minPayStore}
                                    onChange={(e) => setMinPayStore(e.target.value)}
                                    className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3.5 text-sm read-only:bg-[#f1f4f8]"
                                />
                            </div>
                        </div>
                    </TpsCard>
                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 4: STORE ================= */}
            {currentTab === 'store' && (
                <form onSubmit={saveStore} className="space-y-4">
                    <TpsCard
                        icon={<Store className="h-[18px] w-[18px]" />}
                        title="General setup"
                        subtitle="Manage the basic settings that control how stores operate on your platform."
                    >
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            <ToggleRowBox label="Store can cancel order?" statusLabel="Can cancel" checked={canceledByStore} onChange={setCanceledByStore} />
                            <ToggleRowBox label="Product gallery" statusLabel="Gallery" checked={productGallery} onChange={setProductGallery} />
                            {productGallery && (
                                <ToggleRowBox label="Access all products" statusLabel="Can Edit" checked={accessAllProducts} onChange={setAccessAllProducts} />
                            )}
                            <ToggleRowBox label="Store can reply review" statusLabel="Can Reply" checked={storeReviewReply} onChange={setStoreReviewReply} />
                            <ToggleRowBox label="Review section" checked={reviewSection} onChange={setReviewSection} />
                            <ToggleRowBox label="Show Verified Badge" checked={verifiedBadge} onChange={setVerifiedBadge} />
                            <ToggleRowBox label="Store can set low stock" checked={vendorLowStock} onChange={setVendorLowStock} />
                            <ToggleRowBox label="Store can create category" checked={storeCategoryStatus} onChange={setStoreCategoryStatus} />
                            <ToggleRowBox label="Store can edit order" statusLabel="Can Edit" checked={canVendorEditOrder} onChange={setCanVendorEditOrder} />
                        </div>
                    </TpsCard>

                    <TpsCard
                        icon={<CheckSquare className="h-[18px] w-[18px]" />}
                        title="Need approval for"
                        subtitle="Products stores add or change wait for your approval before customers see them."
                        aside={<ToggleRowBox checked={productApproval} onChange={setProductApproval} />}
                    >
                        <p className="mb-3 text-xs text-[#7a879b]">
                            Pharmacy: every new item a store adds always requires admin approval, even when this toggle is off.
                        </p>
                        {productApproval && (
                            <div className="space-y-4">
                                <div className="grid grid-cols-1 gap-4 rounded-[12px] border border-[#e9ecf1] p-4 md:grid-cols-2">
                                    <label className="flex cursor-pointer items-start gap-3">
                                        <input
                                            type="checkbox"
                                            checked={approveNewProduct}
                                            onChange={(e) => setApproveNewProduct(e.target.checked)}
                                            className="mt-1 h-4 w-4 rounded text-[#107980]"
                                        />
                                        <div>
                                            <p className="font-semibold text-[#334257]">Add New Product</p>
                                            <p className="text-xs text-[#7a879b]">Require admin approval each time a store submits a new product.</p>
                                        </div>
                                    </label>
                                    <label className="flex cursor-pointer items-start gap-3">
                                        <input
                                            type="checkbox"
                                            checked={approvePriceUpdate || approveVarUpdate || approveDetailUpdate}
                                            onChange={(e) => {
                                                const v = e.target.checked;
                                                setApprovePriceUpdate(v);
                                                setApproveVarUpdate(v);
                                                setApproveDetailUpdate(v);
                                            }}
                                            className="mt-1 h-4 w-4 rounded text-[#107980]"
                                        />
                                        <div>
                                            <p className="font-semibold text-[#334257]">Update Existing Product</p>
                                            <p className="text-xs text-[#7a879b]">Require admin approval when a store edits product price, variations or details.</p>
                                        </div>
                                    </label>
                                </div>
                                <div className="grid grid-cols-1 gap-3 rounded-[10px] border border-[#e9ecf1] bg-[#f7f9fb] p-3.5 sm:grid-cols-3">
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                        <input type="checkbox" checked={approvePriceUpdate} onChange={(e) => setApprovePriceUpdate(e.target.checked)} className="h-4 w-4 rounded text-[#107980]" />
                                        Update product price
                                    </label>
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                        <input type="checkbox" checked={approveVarUpdate} onChange={(e) => setApproveVarUpdate(e.target.checked)} className="h-4 w-4 rounded text-[#107980]" />
                                        Update product variation
                                    </label>
                                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                        <input type="checkbox" checked={approveDetailUpdate} onChange={(e) => setApproveDetailUpdate(e.target.checked)} className="h-4 w-4 rounded text-[#107980]" />
                                        Update anything in product details
                                    </label>
                                </div>
                            </div>
                        )}
                    </TpsCard>

                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 5: ORDER + CANCEL REASONS ================= */}
            {currentTab === 'order' && (
                <div className="space-y-4">
                    <form onSubmit={saveOrder} className="space-y-4">
                        <TpsCard
                            icon={<ShoppingCart className="h-[18px] w-[18px]" />}
                            title="Order type"
                            subtitle="Choose how customers can receive their orders."
                        >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#dce3ea] p-4">
                                    <input type="checkbox" checked={homeDelivery} onChange={(e) => setHomeDelivery(e.target.checked)} className="h-4 w-4 rounded text-[#107980]" />
                                    <span className="text-sm font-medium text-[#334257]">Home delivery</span>
                                </label>
                                <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#dce3ea] p-4">
                                    <input type="checkbox" checked={takeaway} onChange={(e) => setTakeaway(e.target.checked)} className="h-4 w-4 rounded text-[#107980]" />
                                    <span className="text-sm font-medium text-[#334257]">Takeaway</span>
                                </label>
                                <label className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#dce3ea] p-4">
                                    <input type="checkbox" checked={scheduleOrder} onChange={(e) => setScheduleOrder(e.target.checked)} className="h-4 w-4 rounded text-[#107980]" />
                                    <span className="text-sm font-medium text-[#334257]">Scheduled order</span>
                                </label>
                            </div>
                            {scheduleOrder && (
                                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Time Interval for Scheduled Delivery
                                        </label>
                                        <div className="flex overflow-hidden rounded-[10px] border border-[#dce3ea]">
                                            <input
                                                type="number"
                                                min={0}
                                                value={slotDuration}
                                                onChange={(e) => setSlotDuration(e.target.value)}
                                                className="h-[42px] flex-1 border-0 px-3 text-sm focus:outline-none"
                                            />
                                            <select
                                                value={slotUnit}
                                                onChange={(e) => setSlotUnit(e.target.value)}
                                                className="h-[42px] border-l border-[#dce3ea] bg-[#f7f9fb] px-3 text-sm"
                                            >
                                                <option value="min">Min</option>
                                                <option value="hour">Hour</option>
                                            </select>
                                        </div>
                                    </div>
                                    <ToggleRowBox label="Instant Order" checked={instantOrder} onChange={setInstantOrder} />
                                </div>
                            )}
                        </TpsCard>

                        <TpsCard
                            icon={<Pill className="h-[18px] w-[18px]" />}
                            title="Pharmacy Module Order Settings"
                            subtitle="Configure order-related features for the Pharmacy module."
                        >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <ToggleRowBox label="Prescription Order" checked={rxOrderStatus} onChange={setRxOrderStatus} />
                                <ToggleRowBox label="Repeat Order" checked={repeatOrderStatus} onChange={setRepeatOrderStatus} />
                            </div>
                        </TpsCard>

                        <TpsCard
                            icon={<Layers className="h-[18px] w-[18px]" />}
                            title="Product bundle"
                            subtitle="Enable product bundles and choose modules where bundled products are available."
                            aside={<ToggleRowBox checked={bundleStatus} onChange={setBundleStatus} />}
                        >
                            <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[#dce3ea] p-3.5 sm:grid-cols-4">
                                {Object.keys(bundleMods).map((m) => (
                                    <label key={m} className="inline-flex cursor-pointer items-center gap-2 text-sm capitalize text-[#334257]">
                                        <input
                                            type="checkbox"
                                            checked={bundleMods[m]}
                                            onChange={(e) => setBundleMods((prev) => ({ ...prev, [m]: e.target.checked }))}
                                            className="h-4 w-4 rounded text-[#107980]"
                                        />
                                        {m}
                                    </label>
                                ))}
                            </div>
                        </TpsCard>

                        <TpsCard
                            icon={<Bell className="h-[18px] w-[18px]" />}
                            title="Notification setup"
                            subtitle="Choose how admin order notifications are delivered — manually or through Firebase."
                        >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <ToggleRowBox label="Order Notification for Admin?" checked={adminOrderNotif} onChange={setAdminOrderNotif} />
                                <div>
                                    <span className="mb-1.5 block text-[13px] font-medium text-[#334257]">Order Notification Type</span>
                                    <div className="grid h-[44px] grid-cols-2 gap-3 rounded-[10px] border border-[#dce3ea] px-3.5">
                                        {[
                                            { v: 'firebase', label: 'Firebase' },
                                            { v: 'manual', label: 'Manual' },
                                        ].map((opt) => (
                                            <label key={opt.v} className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                                <input type="radio" checked={notifType === opt.v} onChange={() => setNotifType(opt.v)} />
                                                {opt.label}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </TpsCard>

                        <TpsCard
                            icon={<Package className="h-[18px] w-[18px]" />}
                            title="Extra Packaging Charge"
                            subtitle="Adds an extra fee for orders needing fragile or bulky protection."
                            aside={<ToggleRowBox checked={extraPackStatus} onChange={setExtraPackStatus} />}
                        >
                            <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-[#dce3ea] p-3.5 sm:grid-cols-4">
                                {Object.keys(extraPackMods).map((m) => (
                                    <label key={m} className="inline-flex cursor-pointer items-center gap-2 text-sm capitalize text-[#334257]">
                                        <input
                                            type="checkbox"
                                            checked={extraPackMods[m]}
                                            onChange={(e) => setExtraPackMods((prev) => ({ ...prev, [m]: e.target.checked }))}
                                            className="h-4 w-4 rounded text-[#107980]"
                                        />
                                        {m}
                                    </label>
                                ))}
                            </div>
                        </TpsCard>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <TpsCard
                                icon={<RefreshCw className="h-[18px] w-[18px]" />}
                                title="Monthly Order Setup"
                                subtitle="Shows monthly order reminder on add-to-cart for grocery & pharmacy."
                                aside={<ToggleRowBox checked={monthlyOrderReminder} onChange={setMonthlyOrderReminder} />}
                            />
                            <TpsCard
                                icon={<ShoppingBag className="h-[18px] w-[18px]" />}
                                title="Re-order Feature"
                                subtitle="Customers can easily reorder from past orders."
                                aside={<ToggleRowBox checked={repeatOrderOption} onChange={setRepeatOrderOption} />}
                            />
                        </div>

                        <TpsCard
                            icon={<Wrench className="h-[18px] w-[18px]" />}
                            title="Other Setup"
                            subtitle="Delivery verification and who confirms an order first."
                        >
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <ToggleRowBox label="Order delivery verification" checked={orderDelivVerify} onChange={setOrderDelivVerify} />
                                <div>
                                    <span className="mb-1.5 block text-[13px] font-medium text-[#334257]">Who Will Confirm Order?</span>
                                    <div className="grid h-[44px] grid-cols-2 gap-2 rounded-[10px] border border-[#dce3ea] px-3">
                                        {[
                                            { v: 'store', label: 'Store' },
                                            { v: 'deliveryman', label: 'Deliveryman' },
                                        ].map((opt) => (
                                            <label key={opt.v} className="inline-flex cursor-pointer items-center gap-2 text-sm text-[#334257]">
                                                <input type="radio" checked={orderConfModel === opt.v} onChange={() => setOrderConfModel(opt.v)} />
                                                {opt.label}
                                            </label>
                                        ))}
                                    </div>
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                        Minimum Order Amount ({activeCurrencySymbol})
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={minOrderAmt}
                                        onChange={(e) => setMinOrderAmt(e.target.value)}
                                        className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                    />
                                </div>
                            </div>
                        </TpsCard>

                        <StickySaveBar saving={saving} onReset={() => router.reload()} />
                    </form>

                    {/* Order Cancellation Reasons CRUD */}
                    <TpsCard
                        icon={<X className="h-[18px] w-[18px]" />}
                        title="Setup Order Cancellation Messages"
                        subtitle="Set up cancellation messages to allow users to select a reason when canceling an order."
                    >
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                            <input
                                type="text"
                                value={newCancelReason}
                                onChange={(e) => setNewCancelReason(e.target.value)}
                                placeholder="Ex: Item is broken or unavailable"
                                className="h-[42px] rounded-[10px] border border-[#dce3ea] px-3.5 text-sm md:col-span-2"
                            />
                            <div className="flex gap-2">
                                <select
                                    value={newCancelUserType}
                                    onChange={(e) => setNewCancelUserType(e.target.value)}
                                    className="h-[42px] flex-1 rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                >
                                    <option value="customer">Customer</option>
                                    <option value="store">Store</option>
                                    <option value="deliveryman">Deliveryman</option>
                                    <option value="admin">Admin</option>
                                </select>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        if (!newCancelReason.trim()) return;
                                        await axios.post('/admin/business-settings/order-cancel-reasons/store', {
                                            reason: newCancelReason.trim(),
                                            user_type: newCancelUserType,
                                        });
                                        setNewCancelReason('');
                                        toast.success('Cancellation reason added');
                                        router.reload();
                                    }}
                                    className="h-[42px] rounded-[10px] bg-[#107980] px-4 text-sm font-semibold text-white hover:bg-[#006161]"
                                >
                                    Submit
                                </button>
                            </div>
                        </div>

                        <div className="mt-5">
                            <div className="mb-3 flex items-center justify-between">
                                <h3 className="text-sm font-semibold text-[#334257]">
                                    Order cancellation reason list ({filteredCancelReasons.length})
                                </h3>
                                <select
                                    value={cancelUserFilter}
                                    onChange={(e) => setCancelUserFilter(e.target.value)}
                                    className="h-[36px] rounded-[8px] border border-[#dce3ea] bg-white px-3 text-xs font-medium text-[#334257]"
                                >
                                    <option value="all">All user</option>
                                    <option value="admin">Admin</option>
                                    <option value="store">Store</option>
                                    <option value="customer">Customer</option>
                                    <option value="deliveryman">Deliveryman</option>
                                </select>
                            </div>
                            <div className="overflow-x-auto rounded-[10px] border border-[#e9ecf1]">
                                <table className="min-w-full text-sm">
                                    <thead className="bg-[#f6f9fa] text-[11.5px] font-semibold uppercase tracking-wider text-[#6b7a8d]">
                                        <tr>
                                            <th className="px-4 py-3 text-left">Reason</th>
                                            <th className="px-4 py-3 text-left">User Type</th>
                                            <th className="px-4 py-3 text-left">Status</th>
                                            <th className="px-4 py-3 text-center">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#eef2f5]">
                                        {filteredCancelReasons.map((r) => (
                                            <tr key={r.id}>
                                                <td className="px-4 py-3 font-medium text-[#334257]">{r.reason}</td>
                                                <td className="px-4 py-3 capitalize text-[#4f5a54]">{r.user_type}</td>
                                                <td className="px-4 py-3">
                                                    <StatusToggle
                                                        checked={Boolean(r.status)}
                                                        label={`Toggle ${r.reason}`}
                                                        onToggle={async () => {
                                                            await axios.post(`/admin/business-settings/order-cancel-reasons/status/${r.id}`);
                                                            router.reload();
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex justify-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingCancel(r)}
                                                            className="rounded-lg border border-[#e9ecf1] p-1.5 text-[#107980] hover:bg-[#e3f1f2]"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteCancelId(r.id)}
                                                            className="rounded-lg border border-[#e9ecf1] p-1.5 text-[#e5484d] hover:bg-[#e5484d]/10"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </TpsCard>
                </div>
            )}

            {/* ================= TAB 6: REFUND ================= */}
            {currentTab === 'refund-settings' && (
                <div className="space-y-4">
                    <TpsCard
                        icon={<RotateCcw className="h-[18px] w-[18px]" />}
                        title="Refund request mode"
                        subtitle="Lets customers request refunds on their orders. Turn off to remove the option."
                        aside={
                            <ToggleRowBox
                                checked={refundActive}
                                onChange={async () => {
                                    const res = await axios.post<{ refund_active_status: boolean }>('/admin/business-settings/refund-mode');
                                    setRefundActive(res.data.refund_active_status);
                                    toast.success('Refund mode updated');
                                }}
                            />
                        }
                    />

                    <TpsCard
                        icon={<Receipt className="h-[18px] w-[18px]" />}
                        title="Add refund reason"
                        subtitle="Customers pick one of these reasons when they request a refund."
                    >
                        <div className="flex flex-col gap-3 sm:flex-row">
                            <input
                                type="text"
                                maxLength={150}
                                value={newRefundReason}
                                onChange={(e) => setNewRefundReason(e.target.value)}
                                placeholder="Ex: Item is damaged or expired"
                                className="h-[42px] flex-1 rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                            />
                            <button
                                type="button"
                                onClick={async () => {
                                    if (!newRefundReason.trim()) return;
                                    await axios.post('/admin/business-settings/refund-reason/store', { reason: newRefundReason.trim() });
                                    setNewRefundReason('');
                                    toast.success('Refund reason added');
                                    router.reload();
                                }}
                                className="h-[42px] rounded-[10px] bg-[#107980] px-5 text-sm font-semibold text-white hover:bg-[#006161]"
                            >
                                Save
                            </button>
                        </div>

                        <div className="mt-5">
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                                <h3 className="text-sm font-semibold text-[#334257]">
                                    Refund reason list ({filteredRefundReasons.length})
                                </h3>
                                <div className="relative w-64">
                                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7a879b]" />
                                    <input
                                        type="search"
                                        value={refundSearch}
                                        onChange={(e) => setRefundSearch(e.target.value)}
                                        placeholder="Search reason..."
                                        className="h-[36px] w-full rounded-[8px] border border-[#dce3ea] pl-8 pr-3 text-xs"
                                    />
                                </div>
                            </div>

                            <div className="overflow-x-auto rounded-[10px] border border-[#e9ecf1]">
                                <table className="min-w-full text-sm">
                                    <thead className="bg-[#f6f9fa] text-[11.5px] font-semibold uppercase tracking-wider text-[#6b7a8d]">
                                        <tr>
                                            <th className="px-4 py-3 text-left">Reason</th>
                                            <th className="px-4 py-3 text-left">Status</th>
                                            <th className="px-4 py-3 text-center">Action</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-[#eef2f5]">
                                        {filteredRefundReasons.map((r) => (
                                            <tr key={r.id}>
                                                <td className="px-4 py-3 font-medium text-[#334257]">{r.reason}</td>
                                                <td className="px-4 py-3">
                                                    <StatusToggle
                                                        checked={Boolean(r.status)}
                                                        label={`Toggle ${r.reason}`}
                                                        onToggle={async () => {
                                                            await axios.post(`/admin/business-settings/refund-reason/status/${r.id}`);
                                                            router.reload();
                                                        }}
                                                    />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <div className="flex justify-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingRefund(r)}
                                                            className="rounded-lg border border-[#e9ecf1] p-1.5 text-[#107980] hover:bg-[#e3f1f2]"
                                                        >
                                                            <Pencil className="h-3.5 w-3.5" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteRefundId(r.id)}
                                                            className="rounded-lg border border-[#e9ecf1] p-1.5 text-[#e5484d] hover:bg-[#e5484d]/10"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </TpsCard>
                </div>
            )}

            {/* ================= TAB 7: DELIVERYMAN (PANEL-MANAGED) ================= */}
            {currentTab === 'deliveryman' && (
                <form onSubmit={saveDm} className="space-y-4">
                    <TpsCard
                        icon={<Truck className="h-[18px] w-[18px]" />}
                        title="Basic setup"
                        subtitle="Configure panel-managed delivery fleet assignment limits and registration."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <ToggleRowBox label="Deliveryman Self Registration?" checked={dmSelfReg} onChange={setDmSelfReg} />
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Maximum Assigned Order Limit <span className="text-[#e5484d]">*</span>
                                </label>
                                <input
                                    type="number"
                                    min={1}
                                    max={50}
                                    value={dmMaxOrders}
                                    onChange={(e) => setDmMaxOrders(e.target.value)}
                                    className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                />
                            </div>
                            <ToggleRowBox
                                label="Can A Deliveryman Cancel Order?"
                                statusLabel="Can cancel"
                                checked={dmCanCancel}
                                onChange={setDmCanCancel}
                            />
                        </div>
                    </TpsCard>

                    <TpsCard
                        icon={<Coins className="h-[18px] w-[18px]" />}
                        title="Tips For Deliveryman"
                        subtitle="Customers can give tips to deliverymen during checkout from the Customer App & Website."
                        aside={<ToggleRowBox checked={dmTips} onChange={setDmTips} />}
                    >
                        <div className="rounded-lg bg-[#e8a33d]/10 px-3.5 py-2.5 text-xs text-[#4f5a54]">
                            Admins do not receive commission from tips given to deliverymen; tips pass 100% to deliveryman earnings.
                        </div>
                    </TpsCard>

                    <TpsCard
                        icon={<Wallet className="h-[18px] w-[18px]" />}
                        title="Cash in Hand Controls"
                        subtitle="Configure cash-in-hand limits for deliveryman COD settlements."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                            <ToggleRowBox
                                label="Suspend on Cash In Hand Overflow"
                                checked={dmCashOverflow}
                                onChange={setDmCashOverflow}
                            />
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Cash In hand Max Amount ({activeCurrencySymbol})
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    readOnly={!dmCashOverflow}
                                    value={dmMaxCash}
                                    onChange={(e) => setDmMaxCash(e.target.value)}
                                    className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm read-only:bg-[#f1f4f8]"
                                />
                            </div>
                            <div>
                                <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                    Minimum Payable Amount ({activeCurrencySymbol})
                                </label>
                                <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    readOnly={!dmCashOverflow}
                                    value={dmMinPay}
                                    onChange={(e) => setDmMinPay(e.target.value)}
                                    className="h-[44px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm read-only:bg-[#f1f4f8]"
                                />
                            </div>
                        </div>
                    </TpsCard>

                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 8: CUSTOMER ================= */}
            {currentTab === 'customer' && (
                <form onSubmit={saveCustomer} className="space-y-4">
                    <TpsCard
                        icon={<ShoppingCart className="h-[18px] w-[18px]" />}
                        title="Guest Checkout"
                        subtitle="Customers can order as guests when this feature is enabled."
                        aside={<ToggleRowBox checked={guestCheckout} onChange={setGuestCheckout} />}
                    />
                    <TpsCard
                        icon={<Users className="h-[18px] w-[18px]" />}
                        title="General setup"
                        subtitle="Customer dietary preference filters and restock notification options."
                    >
                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                            <ToggleRowBox label="Customer's Food Preference (Veg/Non-Veg)" checked={vegNonVeg} onChange={setVegNonVeg} />
                            <ToggleRowBox label="Re Stock Notification For Pharmacy Module" checked={rxRestockNotif} onChange={setRxRestockNotif} />
                        </div>
                    </TpsCard>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        <TpsCard
                            icon={<Crown className="h-[18px] w-[18px]" />}
                            title="Pro customer"
                            subtitle="Enable Pro Customer subscription memberships."
                            aside={<ToggleRowBox checked={proMember} onChange={setProMember} />}
                        />
                        <TpsCard
                            icon={<Sparkles className="h-[18px] w-[18px]" />}
                            title="AI Personalization"
                            subtitle="Tailor storefront item, store & category ranking per customer."
                            aside={<ToggleRowBox checked={aiPersonalization} onChange={setAiPersonalization} />}
                        />
                    </div>
                    <TpsCard
                        icon={<Wallet className="h-[18px] w-[18px]" />}
                        title="Customer wallet"
                        subtitle="When active, customers can earn and pay using their wallet balance."
                        aside={<ToggleRowBox checked={walletStatus} onChange={setWalletStatus} />}
                    >
                        {walletStatus && (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <ToggleRowBox label="Refund to Wallet" checked={walletAddRefund} onChange={setWalletAddRefund} />
                                <ToggleRowBox label="Add fund to wallet" checked={addFundStatus} onChange={setAddFundStatus} />
                            </div>
                        )}
                    </TpsCard>
                    <TpsCard
                        icon={<Award className="h-[18px] w-[18px]" />}
                        title="Customer loyalty point"
                        subtitle="Customers earn loyalty points on purchases and convert them to wallet balance."
                        aside={<ToggleRowBox checked={loyaltyStatus} onChange={setLoyaltyStatus} />}
                    >
                        {loyaltyStatus && (
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                        1 {currency} equivalent points
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={loyaltyExchangeRate}
                                        onChange={(e) => setLoyaltyExchangeRate(e.target.value)}
                                        className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                        Loyalty Point Earn Per Order (%)
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={loyaltyEarnPct}
                                        onChange={(e) => setLoyaltyEarnPct(e.target.value)}
                                        className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                        Minimum Point Required To Convert
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={loyaltyMinConvert}
                                        onChange={(e) => setLoyaltyMinConvert(e.target.value)}
                                        className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                    />
                                </div>
                            </div>
                        )}
                    </TpsCard>
                    <TpsCard
                        icon={<UserPlus className="h-[18px] w-[18px]" />}
                        title="Customer Referral Earning Settings"
                        subtitle="Reward customers for referring new buyers with referral discounts."
                        aside={<ToggleRowBox checked={refStatus} onChange={setRefStatus} />}
                    >
                        {refStatus && (
                            <div className="space-y-4">
                                <div>
                                    <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                        Earning Per Referral ({activeCurrencySymbol})
                                    </label>
                                    <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        value={refEarningAmt}
                                        onChange={(e) => setRefEarningAmt(e.target.value)}
                                        className="h-[42px] w-full max-w-sm rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                                    />
                                </div>
                                <div className="grid grid-cols-1 gap-4 border-t border-[#e9ecf1] pt-4 md:grid-cols-3">
                                    <ToggleRowBox
                                        label="First Order Discount"
                                        checked={newCustDiscStatus}
                                        onChange={setNewCustDiscStatus}
                                    />
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Discount amount</label>
                                        <div className="flex overflow-hidden rounded-[10px] border border-[#dce3ea]">
                                            <input
                                                type="number"
                                                min={0}
                                                value={newCustDiscAmt}
                                                onChange={(e) => setNewCustDiscAmt(e.target.value)}
                                                className="h-[42px] flex-1 border-0 px-3 text-sm focus:outline-none"
                                            />
                                            <select
                                                value={newCustDiscType}
                                                onChange={(e) => setNewCustDiscType(e.target.value)}
                                                className="h-[42px] border-l border-[#dce3ea] bg-[#f7f9fb] px-2.5 text-sm"
                                            >
                                                <option value="percentage">%</option>
                                                <option value="amount">{activeCurrencySymbol}</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Validity</label>
                                        <div className="flex overflow-hidden rounded-[10px] border border-[#dce3ea]">
                                            <input
                                                type="number"
                                                min={0}
                                                value={newCustDiscValid}
                                                onChange={(e) => setNewCustDiscValid(e.target.value)}
                                                className="h-[42px] flex-1 border-0 px-3 text-sm focus:outline-none"
                                            />
                                            <select
                                                value={newCustDiscUnit}
                                                onChange={(e) => setNewCustDiscUnit(e.target.value)}
                                                className="h-[42px] border-l border-[#dce3ea] bg-[#f7f9fb] px-2.5 text-sm"
                                            >
                                                <option value="day">Day</option>
                                                <option value="month">Month</option>
                                                <option value="year">Year</option>
                                            </select>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </TpsCard>
                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 9: PRIORITY SETUP ================= */}
            {currentTab === 'priority' && (
                <form onSubmit={savePriority} className="space-y-4">
                    {[
                        {
                            title: 'Category list',
                            sub: 'Most ordered & featured product categories sorting rule.',
                            useDefault: catDefault,
                            setDefault: setCatDefault,
                            sortVal: catSort,
                            setSortVal: setCatSort,
                        },
                        {
                            title: 'Popular stores',
                            sub: 'Customer-facing store ranking across modules.',
                            useDefault: popStoreDefault,
                            setDefault: setPopStoreDefault,
                            sortVal: popStoreSort,
                            setSortVal: setPopStoreSort,
                        },
                        {
                            title: 'Best selling items',
                            sub: 'Product sorting rule for storefront best-selling carousels.',
                            useDefault: bestItemDefault,
                            setDefault: setBestItemDefault,
                            sortVal: bestItemSort,
                            setSortVal: setBestItemSort,
                        },
                        {
                            title: 'New stores',
                            sub: 'Ordering rule for newly onboarded stores.',
                            useDefault: newStoreDefault,
                            setDefault: setNewStoreDefault,
                            sortVal: newStoreSort,
                            setSortVal: setNewStoreSort,
                        },
                    ].map((block) => (
                        <TpsCard key={block.title} icon={<ArrowUpDown className="h-[18px] w-[18px]" />} title={block.title} subtitle={block.sub}>
                            <div className="space-y-3">
                                <label className="flex cursor-pointer items-center justify-between rounded-[10px] border border-[#dce3ea] p-3.5">
                                    <div>
                                        <p className="text-sm font-semibold text-[#334257]">Use default sorting list</p>
                                        <p className="text-xs text-[#7a879b]">Currently sorting this section by system priority.</p>
                                    </div>
                                    <input
                                        type="radio"
                                        checked={block.useDefault}
                                        onChange={() => block.setDefault(true)}
                                        className="h-4 w-4 text-[#107980]"
                                    />
                                </label>
                                <div className="rounded-[10px] border border-[#dce3ea] p-3.5">
                                    <label className="flex cursor-pointer items-center justify-between">
                                        <span className="text-sm font-semibold text-[#334257]">Use custom sorting list</span>
                                        <input
                                            type="radio"
                                            checked={!block.useDefault}
                                            onChange={() => block.setDefault(false)}
                                            className="h-4 w-4 text-[#107980]"
                                        />
                                    </label>
                                    {!block.useDefault && (
                                        <div className="mt-3 grid grid-cols-1 gap-2 rounded-lg bg-[#f7f9fb] p-3 sm:grid-cols-3">
                                            {[
                                                { v: 'latest', label: 'Sort by newest' },
                                                { v: 'oldest', label: 'Sort by first created' },
                                                { v: 'order_count', label: 'Sort by orders' },
                                                { v: 'rating', label: 'Sort by rating' },
                                                { v: 'a_to_z', label: 'Alphabetical (A to Z)' },
                                                { v: 'z_to_a', label: 'Alphabetical (Z to A)' },
                                            ].map((opt) => (
                                                <label key={opt.v} className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[#334257]">
                                                    <input
                                                        type="radio"
                                                        checked={block.sortVal === opt.v}
                                                        onChange={() => block.setSortVal(opt.v)}
                                                    />
                                                    {opt.label}
                                                </label>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </TpsCard>
                    ))}
                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 10: DISBURSEMENT ================= */}
            {currentTab === 'disbursement' && (
                <form onSubmit={saveDisbursement} className="space-y-4">
                    <TpsCard
                        icon={<Coins className="h-[18px] w-[18px]" />}
                        title="Disbursement request type"
                        subtitle="Select manual to approve payouts individually, or automated to generate payout batches on a schedule."
                    >
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {[
                                { v: 'manual', label: 'Manual request' },
                                { v: 'automated', label: 'Automated request' },
                            ].map((opt) => (
                                <label key={opt.v} className="flex cursor-pointer items-center gap-3 rounded-[10px] border border-[#dce3ea] p-4">
                                    <input type="radio" checked={disbType === opt.v} onChange={() => setDisbType(opt.v)} />
                                    <span className="text-sm font-medium text-[#334257]">{opt.label}</span>
                                </label>
                            ))}
                        </div>
                    </TpsCard>

                    {disbType === 'automated' && (
                        <>
                            <TpsCard
                                icon={<Store className="h-[18px] w-[18px]" />}
                                title="Vendor panel disbursement request"
                                subtitle="Configure schedule and minimum threshold for vendor settlement batches."
                            >
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Create disbursements</label>
                                        <select
                                            value={storeDisbPeriod}
                                            onChange={(e) => setStoreDisbPeriod(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                        >
                                            <option value="daily">Daily</option>
                                            <option value="weekly">Weekly</option>
                                            <option value="monthly">Monthly</option>
                                        </select>
                                    </div>
                                    {storeDisbPeriod === 'weekly' && (
                                        <div>
                                            <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Week start</label>
                                            <select
                                                value={storeDisbWeekStart}
                                                onChange={(e) => setStoreDisbWeekStart(e.target.value)}
                                                className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm capitalize"
                                            >
                                                {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => (
                                                    <option key={d} value={d}>
                                                        {d}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Create time</label>
                                        <input
                                            type="time"
                                            value={storeDisbTime}
                                            onChange={(e) => setStoreDisbTime(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Minimum amount ({activeCurrencySymbol})
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={storeDisbMin}
                                            onChange={(e) => setStoreDisbMin(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Waiting time (Days)</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={storeDisbWait}
                                            onChange={(e) => setStoreDisbWait(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                                        />
                                    </div>
                                </div>
                            </TpsCard>

                            <TpsCard
                                icon={<Truck className="h-[18px] w-[18px]" />}
                                title="Deliveryman disbursement request"
                                subtitle="Configure schedule and minimum threshold for panel deliveryman settlement batches."
                            >
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Create disbursements</label>
                                        <select
                                            value={dmDisbPeriod}
                                            onChange={(e) => setDmDisbPeriod(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm"
                                        >
                                            <option value="daily">Daily</option>
                                            <option value="weekly">Weekly</option>
                                            <option value="monthly">Monthly</option>
                                        </select>
                                    </div>
                                    {dmDisbPeriod === 'weekly' && (
                                        <div>
                                            <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Week start</label>
                                            <select
                                                value={dmDisbWeekStart}
                                                onChange={(e) => setDmDisbWeekStart(e.target.value)}
                                                className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] bg-white px-3 text-sm capitalize"
                                            >
                                                {['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'].map((d) => (
                                                    <option key={d} value={d}>
                                                        {d}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    )}
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Create time</label>
                                        <input
                                            type="time"
                                            value={dmDisbTime}
                                            onChange={(e) => setDmDisbTime(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">
                                            Minimum amount ({activeCurrencySymbol})
                                        </label>
                                        <input
                                            type="number"
                                            min={0}
                                            step="0.01"
                                            value={dmDisbMin}
                                            onChange={(e) => setDmDisbMin(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1.5 block text-[13px] font-medium text-[#334257]">Waiting time (Days)</label>
                                        <input
                                            type="number"
                                            min={0}
                                            value={dmDisbWait}
                                            onChange={(e) => setDmDisbWait(e.target.value)}
                                            className="h-[42px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                                        />
                                    </div>
                                </div>
                            </TpsCard>
                        </>
                    )}

                    <StickySaveBar saving={saving} onReset={() => router.reload()} />
                </form>
            )}

            {/* ================= TAB 11: AUTOMATED MESSAGE ================= */}
            {currentTab === 'automated-message' && (
                <TpsCard
                    icon={<MessageSquare className="h-[18px] w-[18px]" />}
                    title="Add automated message"
                    subtitle="Predefined reasons customers pick from when reporting a problem with an order."
                >
                    <div className="flex flex-col gap-3 sm:flex-row">
                        <input
                            type="text"
                            maxLength={150}
                            value={newAutoMsg}
                            onChange={(e) => setNewAutoMsg(e.target.value)}
                            placeholder="Ex: Order arrived missing items"
                            className="h-[42px] flex-1 rounded-[10px] border border-[#dce3ea] px-3.5 text-sm"
                        />
                        <button
                            type="button"
                            onClick={async () => {
                                if (!newAutoMsg.trim()) return;
                                await axios.post('/admin/business-settings/automated-message/store', {
                                    question: newAutoMsg.trim(),
                                    message: newAutoMsg.trim(),
                                    question_for: 'customer',
                                });
                                setNewAutoMsg('');
                                toast.success('Automated message added');
                                router.reload();
                            }}
                            className="h-[42px] rounded-[10px] bg-[#107980] px-5 text-sm font-semibold text-white hover:bg-[#006161]"
                        >
                            Save
                        </button>
                    </div>

                    <div className="mt-5">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-semibold text-[#334257]">
                                Automated message list ({filteredAutoMessages.length})
                            </h3>
                            <div className="relative w-64">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7a879b]" />
                                <input
                                    type="search"
                                    value={autoMsgSearch}
                                    onChange={(e) => setAutoMsgSearch(e.target.value)}
                                    placeholder="Search message..."
                                    className="h-[36px] w-full rounded-[8px] border border-[#dce3ea] pl-8 pr-3 text-xs"
                                />
                            </div>
                        </div>
                        <div className="overflow-x-auto rounded-[10px] border border-[#e9ecf1]">
                            <table className="min-w-full text-sm">
                                <thead className="bg-[#f6f9fa] text-[11.5px] font-semibold uppercase tracking-wider text-[#6b7a8d]">
                                    <tr>
                                        <th className="px-4 py-3 text-left">Message</th>
                                        <th className="px-4 py-3 text-left">Status</th>
                                        <th className="px-4 py-3 text-center">Action</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#eef2f5]">
                                    {filteredAutoMessages.map((m) => (
                                        <tr key={m.id}>
                                            <td className="px-4 py-3 font-medium text-[#334257]">{m.question || m.message}</td>
                                            <td className="px-4 py-3">
                                                <StatusToggle
                                                    checked={Boolean(m.status)}
                                                    label={`Toggle ${m.question || m.message || 'message'}`}
                                                    onToggle={async () => {
                                                        await axios.post(`/admin/business-settings/automated-message/status/${m.id}`);
                                                        router.reload();
                                                    }}
                                                />
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="flex justify-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingAutoMsg(m)}
                                                        className="rounded-lg border border-[#e9ecf1] p-1.5 text-[#107980] hover:bg-[#e3f1f2]"
                                                    >
                                                        <Pencil className="h-3.5 w-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeleteAutoMsgId(m.id)}
                                                        className="rounded-lg border border-[#e9ecf1] p-1.5 text-[#e5484d] hover:bg-[#e5484d]/10"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </TpsCard>
            )}

            {/* ================= MAINTENANCE MODE MODAL ================= */}
            {maintModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
                    <div className="mdb-card w-full max-w-lg p-6">
                        <div className="mb-4 flex items-center justify-between border-b border-[#e9ecf1] pb-3">
                            <h3 className="text-base font-bold text-[#334257]">Activate Maintenance Mode</h3>
                            <button type="button" onClick={() => setMaintModalOpen(false)} className="text-[#7a879b]">
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        <form onSubmit={saveMaintenanceModal} className="space-y-4">
                            <div>
                                <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[#7a879b]">Select Systems</p>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { id: 'user_mobile_app', label: 'User Mobile App' },
                                        { id: 'react_website', label: 'Storefront Website' },
                                        { id: 'vendor_panel', label: 'Vendor Panel' },
                                        { id: 'admin_employee_panel', label: 'Employee Panel' },
                                    ].map((sys) => (
                                        <label key={sys.id} className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#dce3ea] p-2.5 text-xs font-medium text-[#334257]">
                                            <input
                                                type="checkbox"
                                                checked={maintSurfaces.includes(sys.id)}
                                                onChange={(e) =>
                                                    setMaintSurfaces((prev) =>
                                                        e.target.checked ? [...prev, sys.id] : prev.filter((x) => x !== sys.id),
                                                    )
                                                }
                                            />
                                            {sys.label}
                                        </label>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#334257]">Start Date</label>
                                    <input type="date" value={maintStartDate} onChange={(e) => setMaintStartDate(e.target.value)} className="h-[38px] w-full rounded-lg border border-[#dce3ea] px-2.5 text-xs" />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-[#334257]">End Date</label>
                                    <input type="date" value={maintEndDate} onChange={(e) => setMaintEndDate(e.target.value)} className="h-[38px] w-full rounded-lg border border-[#dce3ea] px-2.5 text-xs" />
                                </div>
                            </div>
                            <div>
                                <label className="mb-1 block text-xs font-medium text-[#334257]">Maintenance Message</label>
                                <textarea rows={2} value={maintMessage} onChange={(e) => setMaintMessage(e.target.value)} className="w-full rounded-lg border border-[#dce3ea] p-2.5 text-xs" />
                            </div>
                            <div className="flex justify-end gap-2 pt-2">
                                <button type="button" onClick={() => setMaintModalOpen(false)} className="rounded-lg border border-[#dce3ea] px-4 py-2 text-xs font-semibold text-[#334257]">
                                    Cancel
                                </button>
                                <button type="submit" className="rounded-lg bg-[#107980] px-4 py-2 text-xs font-semibold text-white hover:bg-[#006161]">
                                    Enable Maintenance
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ================= INLINE EDIT MODALS FOR REASONS & MESSAGES ================= */}
            {editingCancel && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
                    <div className="mdb-card w-full max-w-md p-6">
                        <h3 className="mb-3 text-sm font-bold text-[#334257]">Edit Cancellation Reason</h3>
                        <input
                            type="text"
                            value={editingCancel.reason}
                            onChange={(e) => setEditingCancel({ ...editingCancel, reason: e.target.value })}
                            className="mb-3 h-[40px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditingCancel(null)} className="rounded-lg border border-[#dce3ea] px-3.5 py-2 text-xs font-semibold">
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await axios.put(`/admin/business-settings/order-cancel-reasons/update/${editingCancel.id}`, {
                                        reason: editingCancel.reason,
                                        user_type: editingCancel.user_type,
                                    });
                                    setEditingCancel(null);
                                    toast.success('Updated');
                                    router.reload();
                                }}
                                className="rounded-lg bg-[#107980] px-4 py-2 text-xs font-semibold text-white"
                            >
                                Save
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {editingRefund && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
                    <div className="mdb-card w-full max-w-md p-6">
                        <h3 className="mb-3 text-sm font-bold text-[#334257]">Edit Refund Reason</h3>
                        <input
                            type="text"
                            value={editingRefund.reason}
                            onChange={(e) => setEditingRefund({ ...editingRefund, reason: e.target.value })}
                            className="mb-3 h-[40px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditingRefund(null)} className="rounded-lg border border-[#dce3ea] px-3.5 py-2 text-xs font-semibold">
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    await axios.put(`/admin/business-settings/refund-reason/update/${editingRefund.id}`, {
                                        reason: editingRefund.reason,
                                    });
                                    setEditingRefund(null);
                                    toast.success('Updated');
                                    router.reload();
                                }}
                                className="rounded-lg bg-[#107980] px-4 py-2 text-xs font-semibold text-white"
                            >
                                Save
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {editingAutoMsg && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4">
                    <div className="mdb-card w-full max-w-md p-6">
                        <h3 className="mb-3 text-sm font-bold text-[#334257]">Edit Automated Message</h3>
                        <input
                            type="text"
                            value={editingAutoMsg.question ?? editingAutoMsg.message ?? ''}
                            onChange={(e) =>
                                setEditingAutoMsg({
                                    ...editingAutoMsg,
                                    question: e.target.value,
                                    message: e.target.value,
                                })
                            }
                            className="mb-3 h-[40px] w-full rounded-[10px] border border-[#dce3ea] px-3 text-sm"
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setEditingAutoMsg(null)} className="rounded-lg border border-[#dce3ea] px-3.5 py-2 text-xs font-semibold">
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={async () => {
                                    const val = (editingAutoMsg.question || editingAutoMsg.message || '').trim();
                                    if (!val) return;
                                    await axios.put(`/admin/business-settings/automated-message/update/${editingAutoMsg.id}`, {
                                        question: val,
                                        message: val,
                                    });
                                    setEditingAutoMsg(null);
                                    toast.success('Updated');
                                    router.reload();
                                }}
                                className="rounded-lg bg-[#107980] px-4 py-2 text-xs font-semibold text-white"
                            >
                                Save
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={deleteCancelId !== null}
                onOpenChange={(o) => !o && setDeleteCancelId(null)}
                title="Delete Cancellation Reason"
                description="Are you sure you want to remove this cancellation reason?"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteCancelId) return;
                    await axios.delete(`/admin/business-settings/order-cancel-reasons/delete/${deleteCancelId}`);
                    setDeleteCancelId(null);
                    toast.success('Deleted');
                    router.reload();
                }}
            />

            <ConfirmModal
                open={deleteRefundId !== null}
                onOpenChange={(o) => !o && setDeleteRefundId(null)}
                title="Delete Refund Reason"
                description="Are you sure you want to remove this refund reason?"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteRefundId) return;
                    await axios.delete(`/admin/business-settings/refund-reason/delete/${deleteRefundId}`);
                    setDeleteRefundId(null);
                    toast.success('Deleted');
                    router.reload();
                }}
            />

            <ConfirmModal
                open={deleteAutoMsgId !== null}
                onOpenChange={(o) => !o && setDeleteAutoMsgId(null)}
                title="Delete Automated Message"
                description="Are you sure you want to remove this automated message?"
                tone="danger"
                onConfirm={async () => {
                    if (!deleteAutoMsgId) return;
                    await axios.delete(`/admin/business-settings/automated-message/delete/${deleteAutoMsgId}`);
                    setDeleteAutoMsgId(null);
                    toast.success('Deleted');
                    router.reload();
                }}
            />
        </AdminShell>
    );
}
