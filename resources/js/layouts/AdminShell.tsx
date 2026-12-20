import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity,
    BadgePercent,
    BarChart3,
    Bell,
    Boxes,
    Building2,
    ChevronDown,
    Command,
    CreditCard,
    FileText,
    Globe,
    Layers,
    LayoutDashboard,
    LogOut,
    MapPin,
    Megaphone,
    Menu,
    MessageSquare,
    Package,
    PanelLeftClose,
    PanelLeftOpen,
    Pill,
    Receipt,
    Settings,
    ShieldCheck,
    ShoppingBag,
    ShoppingCart,
    Store,
    Truck,
    UserCheck,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { ToastProvider, useToast } from '@/components/ui/ToastProvider';
import type { SharedPageProps } from '@/types';

type WorkspaceKey = 'module' | 'users' | 'finance' | 'reports' | 'dispatch' | 'settings';

interface NavLinkItem {
    label: string;
    href: string;
    permission?: string;
    visible?: boolean;
}

interface NavGroup {
    id: string;
    label: string;
    icon: ReactNode;
    items: NavLinkItem[];
}

function AdminShellInner({
    children,
    title,
    subtitle,
    actions,
    forceCollapseSidebar = false,
}: {
    children: ReactNode;
    title?: string;
    subtitle?: string;
    actions?: ReactNode;
    forceCollapseSidebar?: boolean;
}) {
    const page = usePage<SharedPageProps>();
    const { appName, auth, activeModule, modules, siteDirection, flash } = page.props;
    const currentUrl = page.url;
    const toast = useToast();

    const [collapsed, setCollapsed] = useState<boolean>(() => {
        if (forceCollapseSidebar) return true;
        if (typeof window !== 'undefined') {
            return window.localStorage.getItem('dp_sidebar_collapsed') === '1';
        }
        return false;
    });
    const [mobileOpen, setMobileOpen] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [moduleMenuOpen, setModuleMenuOpen] = useState(false);
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
    const [bellOpen, setBellOpen] = useState(false);

    useEffect(() => {
        if (forceCollapseSidebar) {
            setCollapsed(true);
        }
    }, [forceCollapseSidebar]);

    useEffect(() => {
        if (flash?.success) toast.success('Success', flash.success);
        if (flash?.error) toast.error('Error', flash.error);
        if (flash?.warning) toast.warning('Notice', flash.warning);
    }, [flash?.success, flash?.error, flash?.warning, toast]);

    useEffect(() => {
        let active = true;
        const poll = async () => {
            try {
                const { data } = await axios.get<{ new_orders?: number }>('/admin/get-store-data');
                if (active && typeof data.new_orders === 'number') {
                    setPendingOrdersCount(data.new_orders);
                }
            } catch {
                // ignore background poll errors
            }
        };
        void poll();
        const id = window.setInterval(poll, 30000);
        return () => {
            active = false;
            window.clearInterval(id);
        };
    }, []);

    const can = (perm?: string): boolean => {
        if (!perm) return true;
        if (auth.user?.is_super_admin) {
            if (perm === 'zone' && auth.user.zone_id !== null) return false;
            return true;
        }
        return auth.permissions.includes(perm);
    };

    const caps = activeModule?.capabilities;
    const isParcel = caps?.is_parcel ?? false;
    const isPharmacy = activeModule?.module_type === 'pharmacy';
    const isFood = activeModule?.module_type === 'food';

    const activeWorkspace: WorkspaceKey = useMemo(() => {
        if (currentUrl.startsWith('/admin/users') || currentUrl.startsWith('/admin/pro-customer') || currentUrl.startsWith('/admin/message')) {
            return 'users';
        }
        if (currentUrl.startsWith('/admin/transactions/report') || currentUrl.startsWith('/admin/report')) {
            return 'reports';
        }
        if (currentUrl.startsWith('/admin/transactions') || currentUrl.startsWith('/taxvat')) {
            return 'finance';
        }
        if (currentUrl.startsWith('/admin/dispatch')) {
            return 'dispatch';
        }
        if (
            currentUrl.startsWith('/admin/business-settings') ||
            currentUrl.startsWith('/admin/delivery-management') ||
            currentUrl.startsWith('/admin/landing-page')
        ) {
            return 'settings';
        }
        return 'module';
    }, [currentUrl]);

    const workspaceNav: Record<WorkspaceKey, NavGroup[]> = useMemo(
        () => ({
            module: [
                {
                    id: 'overview',
                    label: 'Overview',
                    icon: <LayoutDashboard className="h-4 w-4" />,
                    items: [
                        { label: 'Module Dashboard', href: '/admin', permission: 'dashboard' },
                        { label: 'POS Terminal', href: '/admin/pos', permission: 'pos', visible: !isParcel },
                    ],
                },
                {
                    id: 'orders',
                    label: isParcel ? 'Parcel Orders' : 'Order Management',
                    icon: <ShoppingCart className="h-4 w-4" />,
                    items: [
                        { label: 'All Orders', href: '/admin/order/list/all', permission: 'order', visible: !isParcel },
                        { label: 'Offline Payments', href: '/admin/order/offline/payment/list/all', permission: 'order', visible: !isParcel },
                        { label: 'Refund Requests', href: '/admin/refund/requested', permission: 'order', visible: !isParcel },
                        { label: 'Parcel Orders', href: '/admin/parcel/orders/all', permission: 'parcel', visible: isParcel },
                        { label: 'Parcel Categories', href: '/admin/parcel/category', permission: 'parcel', visible: isParcel },
                        { label: 'Prescription Requests', href: '/admin/prescription-request', permission: 'prescription_request', visible: isPharmacy },
                    ],
                },
                {
                    id: 'catalog',
                    label: isFood ? 'Food & Menu' : 'Product & Catalog',
                    icon: isPharmacy ? <Pill className="h-4 w-4" /> : <Package className="h-4 w-4" />,
                    items: [
                        { label: 'Items', href: '/admin/item/list', permission: 'item', visible: !isParcel },
                        { label: 'Add New Item', href: '/admin/item/add-new', permission: 'item', visible: !isParcel },
                        { label: 'Pending Approvals', href: '/admin/item/requested/item/view', permission: 'item', visible: !isParcel && !isPharmacy },
                        { label: 'Product Gallery', href: '/admin/item/product-gallery', permission: 'item', visible: !isParcel && (caps?.product_gallery ?? true) },
                        { label: 'Pharmacy Master Items', href: '/admin/pharmacy-item/list', permission: 'item', visible: isPharmacy },
                        { label: 'Pharmacy Approvals', href: '/admin/pharmacy-item/requests', permission: 'item', visible: isPharmacy },
                        { label: 'Common Conditions', href: '/admin/common-condition', permission: 'category', visible: caps?.common_condition ?? false },
                        { label: 'Medicine Forms', href: '/admin/medicine-form', permission: 'category', visible: isPharmacy },
                        { label: 'Categories', href: '/admin/category/add', permission: 'category', visible: !isParcel },
                        { label: 'Attributes', href: '/admin/attribute', permission: 'category', visible: !isParcel && !isFood },
                        { label: 'Units', href: '/admin/unit', permission: 'category', visible: caps?.unit ?? true },
                        { label: 'Brands', href: '/admin/brand', permission: 'category', visible: caps?.brand ?? false },
                        { label: 'Addons', href: '/admin/addon', permission: 'addon', visible: caps?.add_on ?? false },
                    ],
                },
                {
                    id: 'stores',
                    label: isFood ? 'Restaurants' : 'Stores & Vendors',
                    icon: <Store className="h-4 w-4" />,
                    items: [
                        { label: 'Store List', href: '/admin/store/list', permission: 'store', visible: !isParcel },
                        { label: 'Add New Store', href: '/admin/store/add', permission: 'store', visible: !isParcel },
                        { label: 'Store Requests', href: '/admin/store/pending-requests', permission: 'store', visible: !isParcel },
                        { label: 'Vendor Accounts', href: '/admin/users/vendor/list', permission: 'store', visible: !isParcel },
                    ],
                },
                {
                    id: 'promotions',
                    label: 'Marketing & Reels',
                    icon: <Megaphone className="h-4 w-4" />,
                    items: [
                        { label: 'Coupons', href: '/admin/coupon/add-new', permission: 'coupon', visible: !isParcel },
                        { label: 'Flash Sales', href: '/admin/flash-sale/add-new', permission: 'campaign', visible: !isParcel },
                        { label: 'Campaigns', href: '/admin/campaign/basic/list', permission: 'campaign', visible: !isParcel },
                        { label: 'BOGO Offers', href: '/admin/bogo-offer', permission: 'coupon', visible: !isParcel },
                        { label: 'Happy Hours', href: '/admin/happy-hour', permission: 'coupon', visible: !isParcel },
                        { label: 'Bundles', href: '/admin/bundle', permission: 'coupon', visible: !isParcel },
                        { label: 'Banners', href: '/admin/banner/add-new', permission: 'banner' },
                        { label: 'Smart Banners', href: '/admin/business-settings/zone/smart-banner', permission: 'banner' },
                        { label: 'Advertisements', href: '/admin/advertisement', permission: 'coupon', visible: !isParcel },
                        { label: 'Push Notifications', href: '/admin/notification/add-new', permission: 'notification' },
                        { label: 'Shoppable Reels', href: '/admin/reels', permission: 'reels', visible: !isParcel },
                    ],
                },
            ],
            users: [
                {
                    id: 'users-overview',
                    label: 'Users Overview',
                    icon: <Users className="h-4 w-4" />,
                    items: [{ label: 'Overview Dashboard', href: '/admin/users', permission: 'user_overview' }],
                },
                {
                    id: 'customers',
                    label: 'Customers & Support',
                    icon: <UserCheck className="h-4 w-4" />,
                    items: [
                        { label: 'Customer List', href: '/admin/users/customer/list', permission: 'customer_management' },
                        { label: 'Add Fund / Wallet', href: '/admin/users/customer/wallet/add-fund', permission: 'customer_wallet' },
                        { label: 'Wallet Bonus', href: '/admin/users/customer/wallet/bonus', permission: 'customer_wallet' },
                        { label: 'Loyalty Points', href: '/admin/users/customer/loyalty-point/report', permission: 'customer_loyalty_point' },
                        { label: 'CashBack Offers', href: '/admin/users/cashback', permission: 'cashback' },
                        { label: 'ProCustomer Plans', href: '/admin/pro-customer/plan', permission: 'pro_customer_subscription' },
                        { label: 'ProCustomer Subscribers', href: '/admin/pro-customer/list', permission: 'customer_management' },
                        { label: 'Live Chat', href: '/admin/message/list', permission: 'customer_management' },
                        { label: 'Contact Messages', href: '/admin/users/contact/contact-list', permission: 'customer_management' },
                    ],
                },
                {
                    id: 'fleet',
                    label: 'Delivery Fleet (Panel)',
                    icon: <Truck className="h-4 w-4" />,
                    items: [
                        { label: 'Deliverymen List', href: '/admin/users/delivery-man/list', permission: 'deliveryman' },
                        { label: 'Add Deliveryman', href: '/admin/users/delivery-man/add', permission: 'deliveryman' },
                        { label: 'Applications', href: '/admin/users/delivery-man/new', permission: 'deliveryman' },
                        { label: 'DM Reviews', href: '/admin/users/delivery-man/reviews/list', permission: 'deliveryman' },
                    ],
                },
                {
                    id: 'staff',
                    label: 'Admin Staff & RBAC',
                    icon: <ShieldCheck className="h-4 w-4" />,
                    items: [
                        { label: 'Custom Roles', href: '/admin/users/custom-role/create', permission: 'employee' },
                        { label: 'Admin Employees', href: '/admin/users/employee/list', permission: 'employee' },
                    ],
                },
            ],
            finance: [
                {
                    id: 'finance-core',
                    label: 'Settlements & Payouts',
                    icon: <Wallet className="h-4 w-4" />,
                    items: [
                        { label: 'Finance Dashboard', href: '/admin/transactions', permission: 'dashboard' },
                        { label: 'Store Withdrawals', href: '/admin/transactions/store/withdraw_list', permission: 'withdraw_list' },
                        { label: 'DM Withdrawals', href: '/admin/transactions/delivery-man/withdraw_list', permission: 'withdraw_list' },
                        { label: 'Store Disbursements', href: '/admin/transactions/store-disbursement/list', permission: 'disbursement' },
                        { label: 'DM Disbursements', href: '/admin/transactions/dm-disbursement/list', permission: 'disbursement' },
                        { label: 'Collect Cash', href: '/admin/transactions/account-transaction', permission: 'collect_cash' },
                        { label: 'Pay DM Earnings', href: '/admin/transactions/provide-deliveryman-earnings', permission: 'provide_dm_earning' },
                        { label: 'Withdrawal Methods', href: '/admin/transactions/withdraw-method/list', permission: 'withdraw_method' },
                    ],
                },
                {
                    id: 'tax',
                    label: 'Tax & VAT Engine',
                    icon: <Receipt className="h-4 w-4" />,
                    items: [
                        { label: 'Tax / VAT Rates', href: '/taxvat/get-taxvat-data', permission: 'system_tax' },
                        { label: 'System Tax Setup', href: '/taxvat/system-taxvat', permission: 'system_tax' },
                    ],
                },
            ],
            reports: [
                {
                    id: 'reports-main',
                    label: 'Financial & Sales Reports',
                    icon: <BarChart3 className="h-4 w-4" />,
                    items: [
                        { label: 'Day-Wise Transactions', href: '/admin/transactions/report/day-wise-report', permission: 'report' },
                        { label: 'Admin Earnings', href: '/admin/transactions/report/admin-earning-report', permission: 'earning_report' },
                        { label: 'Store Earnings', href: '/admin/transactions/report/store-earning-report', permission: 'earning_report' },
                        { label: 'DM Earnings', href: '/admin/transactions/report/deliveryman-earning-report', permission: 'earning_report' },
                        { label: 'Order Sales', href: '/admin/transactions/report/order-report', permission: 'sales_report' },
                        { label: 'Item-Wise Sales', href: '/admin/transactions/report/item-wise-report', permission: 'performance_report' },
                        { label: 'Store Summary', href: '/admin/transactions/report/store-summary-report', permission: 'performance_report' },
                        { label: 'Low Stock Report', href: '/admin/transactions/report/low-stock-report', permission: 'report' },
                        { label: 'Expense Report', href: '/admin/transactions/report/expense-report', permission: 'expense_report' },
                        { label: 'Disbursement Report', href: '/admin/transactions/report/disbursement-report', permission: 'disbursement_report' },
                        { label: 'Admin Tax Report', href: '/admin/transactions/report/get-tax-report', permission: 'admin_text_module' },
                        { label: 'Vendor VAT Report', href: '/admin/transactions/report/vendor-wise-taxes', permission: 'vendor_vat_report' },
                    ],
                },
            ],
            dispatch: [
                {
                    id: 'dispatch-live',
                    label: 'Live Dispatch',
                    icon: <Activity className="h-4 w-4" />,
                    items: [
                        { label: 'Dispatch Overview', href: '/admin/dispatch', permission: 'dispatch' },
                        { label: 'Active Orders Queue', href: '/admin/dispatch/list/all', permission: 'dispatch' },
                    ],
                },
            ],
            settings: [
                {
                    id: 'singapore-logistics',
                    label: 'Singapore Zones & Delivery',
                    icon: <MapPin className="h-4 w-4" />,
                    items: [
                        { label: 'Zones & Polygons', href: '/admin/business-settings/zone', permission: 'settings' },
                        { label: 'Delivery Rules', href: '/admin/delivery-management/delivery-rule', permission: 'settings' },
                        { label: 'Singapore Areas', href: '/admin/delivery-management/area', permission: 'settings' },
                        { label: 'Postal / Zip Codes', href: '/admin/delivery-management/zip-code', permission: 'settings' },
                        { label: 'ETA Configurations', href: '/admin/delivery-management/eta', permission: 'settings' },
                        { label: 'Surge Pricing', href: '/admin/delivery-management/surge-price', permission: 'settings' },
                        { label: 'Free Delivery', href: '/admin/delivery-management/free-delivery', permission: 'settings' },
                        { label: 'Speed Tiers (Express/Saver)', href: '/admin/delivery-management/additional-charge', permission: 'settings' },
                        { label: 'Vehicle Categories', href: '/admin/delivery-management/vehicle', permission: 'settings' },
                    ],
                },
                {
                    id: 'platform-setup',
                    label: 'Business & Module Setup',
                    icon: <Settings className="h-4 w-4" />,
                    items: [
                        { label: 'Business Settings', href: '/admin/business-settings/business-setup', permission: 'settings' },
                        { label: 'Order & Refund Settings', href: '/admin/business-settings/business-setup/order', permission: 'settings' },
                        { label: 'Deliveryman Settings', href: '/admin/business-settings/business-setup/deliveryman', permission: 'settings' },
                        { label: 'Business Modules', href: '/admin/business-settings/module', permission: 'module' },
                        { label: 'Subscription Packages', href: '/admin/business-settings/subscription/subscription-package', permission: 'subscription' },
                        { label: 'Offline Payment Methods', href: '/admin/business-settings/offline-payment', permission: 'settings' },
                        { label: 'Cancel & Refund Reasons', href: '/admin/business-settings/order-cancel-reasons', permission: 'settings' },
                    ],
                },
                {
                    id: 'integrations',
                    label: 'Third-Party, CMS & System',
                    icon: <Layers className="h-4 w-4" />,
                    items: [
                        { label: 'Third-Party & Gateways', href: '/admin/business-settings/third-party/payment-method', permission: 'third_party-ms' },
                        { label: 'ERP Integration & Tokens', href: '/admin/business-settings/third-party/integration', permission: 'third_party-ms' },
                        { label: 'OpenAI & AI Auto-Fill', href: '/admin/business-settings/open-ai', permission: 'third_party-ms' },
                        { label: 'Email & Notification Gates', href: '/admin/business-settings/third-party/notification-setup', permission: 'notification_setup' },
                        { label: 'Legal & Business Pages', href: '/admin/business-settings/pages/business-page', permission: 'business_pages' },
                        { label: 'SEO & Social Media', href: '/admin/business-settings/seo-settings', permission: 'seo' },
                        { label: 'Languages', href: '/admin/business-settings/language', permission: 'system_config' },
                        { label: 'Login URLs & Auth', href: '/admin/business-settings/login-url-setup', permission: 'login_setup' },
                        { label: 'File Manager', href: '/admin/business-settings/file-manager', permission: 'gallery' },
                        { label: 'DB Backup & Clean', href: '/admin/business-settings/database/backup', permission: 'database_backup' },
                    ],
                },
            ],
        }),
        [isParcel, isPharmacy, isFood, caps],
    );

    const visibleGroups = useMemo(() => {
        return workspaceNav[activeWorkspace]
            .map((grp) => ({
                ...grp,
                items: grp.items.filter((item) => item.visible !== false && can(item.permission)),
            }))
            .filter((grp) => grp.items.length > 0);
    }, [workspaceNav, activeWorkspace, auth.permissions]);

    const workspaceTabs: Array<{ key: WorkspaceKey; label: string; href: string }> = [
        { key: 'module', label: 'Module', href: '/admin' },
        { key: 'users', label: 'Users', href: '/admin/users' },
        { key: 'finance', label: 'Finance', href: '/admin/transactions' },
        { key: 'reports', label: 'Reports', href: '/admin/transactions/report/day-wise-report' },
        { key: 'dispatch', label: 'Dispatch', href: '/admin/dispatch' },
        { key: 'settings', label: 'Settings', href: '/admin/business-settings/business-setup' },
    ];

    const toggleCollapse = () => {
        const next = !collapsed;
        setCollapsed(next);
        window.localStorage.setItem('dp_sidebar_collapsed', next ? '1' : '0');
    };

    const handleModuleSwitch = (moduleId: number) => {
        setModuleMenuOpen(false);
        router.visit(`${currentUrl.split('?')[0]}?module_id=${moduleId}`);
    };

    const toggleDirection = () => {
        const next = siteDirection === 'rtl' ? 'ltr' : 'rtl';
        router.post('/admin/business-settings/site_direction', { direction: next }, { preserveScroll: true });
    };

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

            {/* Topbar (64px) */}
            <header className="sticky top-0 z-40 h-16 bg-white border-b border-slate-200 flex items-center justify-between px-4 gap-3">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(!mobileOpen)}
                        className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                        aria-label="Open navigation"
                    >
                        <Menu className="h-5 w-5" />
                    </button>

                    <Link href="/admin" className="flex items-center gap-2.5 shrink-0">
                        <div className="h-8 w-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-bold text-sm">
                            DP
                        </div>
                        <span className="hidden sm:inline font-bold text-sm tracking-tight text-slate-900">{appName}</span>
                    </Link>

                    <button
                        type="button"
                        onClick={toggleCollapse}
                        className="hidden lg:inline-flex rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                        aria-label="Toggle sidebar"
                    >
                        {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
                    </button>

                    <nav role="tablist" className="hidden md:flex items-center gap-1 ml-2">
                        {workspaceTabs.map((tab) => {
                            const isActive = activeWorkspace === tab.key;
                            return (
                                <Link
                                    key={tab.key}
                                    href={tab.href}
                                    className={`px-3 py-2 text-xs font-medium rounded-lg transition-colors ${
                                        isActive
                                            ? 'bg-teal-50 text-teal-800 font-semibold'
                                            : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                    }`}
                                >
                                    {tab.label}
                                </Link>
                            );
                        })}
                    </nav>
                </div>

                <div className="flex items-center gap-2">
                    {/* Module Switcher */}
                    {modules.length > 0 && (
                        <div className="relative">
                            <button
                                type="button"
                                onClick={() => setModuleMenuOpen(!moduleMenuOpen)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                            >
                                <Boxes className="h-3.5 w-3.5 text-teal-700" />
                                <span className="hidden sm:inline">{activeModule?.module_name ?? 'Select Module'}</span>
                                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                            </button>
                            {moduleMenuOpen && (
                                <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-50">
                                    {modules.map((mod) => (
                                        <button
                                            key={mod.id}
                                            type="button"
                                            onClick={() => handleModuleSwitch(mod.id)}
                                            className={`w-full flex items-center justify-between rounded-lg px-3 py-2 text-xs font-medium ${
                                                activeModule?.id === mod.id
                                                    ? 'bg-teal-50 text-teal-800'
                                                    : 'text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            <span>{mod.module_name}</span>
                                            <span className="uppercase text-[10px] text-slate-400">{mod.module_type}</span>
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {/* Global Search */}
                    <button
                        type="button"
                        onClick={() => setPaletteOpen(true)}
                        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100"
                    >
                        <Command className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">Search...</span>
                        <kbd className="hidden md:inline rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 border border-slate-200">
                            Ctrl+K
                        </kbd>
                    </button>

                    {/* New Order Bell */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setBellOpen(!bellOpen)}
                            aria-label="Order alerts"
                            className="relative rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                        >
                            <Bell className="h-4 w-4" />
                            {pendingOrdersCount > 0 && (
                                <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] rounded-full bg-amber-500 px-1 text-[10px] font-bold text-white flex items-center justify-center">
                                    {pendingOrdersCount}
                                </span>
                            )}
                        </button>
                        {bellOpen && (
                            <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-xl z-50 text-xs">
                                <p className="font-semibold text-slate-900">Active Pending Orders</p>
                                <p className="mt-1 text-slate-600">
                                    {pendingOrdersCount} unchecked/pending order(s) waiting in queue.
                                </p>
                                <Link
                                    href="/admin/order/list/pending"
                                    onClick={() => setBellOpen(false)}
                                    className="mt-2.5 inline-block font-medium text-teal-700 hover:underline"
                                >
                                    View pending orders →
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* Direction toggle */}
                    <button
                        type="button"
                        onClick={toggleDirection}
                        title="Toggle LTR/RTL"
                        className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                    >
                        <Globe className="h-4 w-4" />
                    </button>

                    {/* User Menu */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setUserMenuOpen(!userMenuOpen)}
                            className="flex items-center gap-2 rounded-lg pl-2 pr-2.5 py-1 hover:bg-slate-100"
                        >
                            <div className="h-7 w-7 rounded-full bg-slate-900 text-white flex items-center justify-center text-xs font-semibold">
                                {(auth.user?.f_name?.[0] ?? 'A').toUpperCase()}
                            </div>
                            <div className="hidden xl:block text-left">
                                <p className="text-xs font-semibold text-slate-900 leading-none">
                                    {auth.user?.f_name ?? 'Admin'} {auth.user?.l_name ?? ''}
                                </p>
                                <p className="text-[10px] text-slate-500 mt-0.5">{auth.user?.role_name ?? 'Super Admin'}</p>
                            </div>
                        </button>
                        {userMenuOpen && (
                            <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl z-50 text-xs">
                                <div className="px-3 py-2 border-b border-slate-100">
                                    <p className="font-semibold text-slate-900 truncate">{auth.user?.email}</p>
                                    {auth.user?.zone_id && (
                                        <p className="text-[10px] text-amber-700 mt-0.5">Zone #{auth.user.zone_id} Scoped</p>
                                    )}
                                </div>
                                <Link
                                    href="/admin/settings"
                                    onClick={() => setUserMenuOpen(false)}
                                    className="flex items-center gap-2 rounded-lg px-3 py-2 text-slate-700 hover:bg-slate-50"
                                >
                                    <Settings className="h-3.5 w-3.5" />
                                    Profile & Password
                                </Link>
                                <Link
                                    href="/logout"
                                    method="post"
                                    as="button"
                                    className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-rose-600 hover:bg-rose-50"
                                >
                                    <LogOut className="h-3.5 w-3.5" />
                                    Sign Out
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            <div className="flex flex-1 min-h-0">
                {/* Mobile drawer backdrop */}
                {mobileOpen && (
                    <div
                        className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
                        onClick={() => setMobileOpen(false)}
                    />
                )}

                {/* Sidebar */}
                <aside
                    className={`fixed lg:static inset-y-0 left-0 z-50 flex flex-col bg-slate-900 text-slate-300 transition-all duration-200 ${
                        mobileOpen ? 'translate-x-0 w-64' : '-translate-x-full lg:translate-x-0'
                    } ${collapsed ? 'lg:w-[68px]' : 'lg:w-64'}`}
                >
                    <div className="flex lg:hidden items-center justify-between px-4 h-16 border-b border-slate-800">
                        <span className="font-bold text-white text-sm">{appName}</span>
                        <button type="button" onClick={() => setMobileOpen(false)} className="text-slate-400">
                            <X className="h-5 w-5" />
                        </button>
                    </div>

                    <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
                        {visibleGroups.map((group) => (
                            <div key={group.id}>
                                <div className="flex items-center gap-2 px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                    {group.icon}
                                    {!collapsed && <span>{group.label}</span>}
                                </div>
                                {!collapsed && (
                                    <ul className="space-y-0.5">
                                        {group.items.map((item) => {
                                            const active =
                                                item.href === '/admin'
                                                    ? currentUrl === '/admin'
                                                    : currentUrl.startsWith(item.href);
                                            return (
                                                <li key={item.href}>
                                                    <Link
                                                        href={item.href}
                                                        onClick={() => setMobileOpen(false)}
                                                        className={`block rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                                                            active
                                                                ? 'bg-teal-700/20 text-teal-300 font-semibold'
                                                                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                                                        }`}
                                                    >
                                                        {item.label}
                                                    </Link>
                                                </li>
                                            );
                                        })}
                                    </ul>
                                )}
                            </div>
                        ))}
                    </div>

                    {!collapsed && (
                        <div className="border-t border-slate-800 p-3 text-[11px] text-slate-400">
                            <p className="font-medium text-slate-300 truncate">Dawood Provision Pte Ltd</p>
                            <p className="truncate">Potong Pasir, Singapore 350137</p>
                        </div>
                    )}
                </aside>

                {/* Main Content */}
                <main id="main-content" className="flex-1 min-w-0 overflow-y-auto px-4 sm:px-6 py-5">
                    <div className="max-w-[1600px] mx-auto space-y-5">
                        {(title || actions) && (
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    {title && <h1 className="text-xl font-bold text-slate-900">{title}</h1>}
                                    {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
                                </div>
                                {actions && <div className="flex items-center gap-2">{actions}</div>}
                            </div>
                        )}
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}

export function AdminShell(props: {
    children: ReactNode;
    title?: string;
    subtitle?: string;
    actions?: ReactNode;
    forceCollapseSidebar?: boolean;
}) {
    return (
        <ToastProvider>
            <AdminShellInner {...props} />
        </ToastProvider>
    );
}
