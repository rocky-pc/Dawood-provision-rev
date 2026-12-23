import { Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    Activity,
    Banknote,
    BarChart3,
    Bell,
    Bike,
    Blocks,
    Boxes,
    Briefcase,
    ChevronDown,
    ChevronRight,
    Coins,
    CreditCard,
    FileText,
    FolderOpen,
    Gauge,
    Globe,
    HandCoins,
    Languages,
    Layers,
    LayoutDashboard,
    LayoutGrid,
    LogOut,
    Mail,
    MapPinned,
    Maximize2,
    Megaphone,
    Menu,
    MessageSquare,
    Minimize2,
    Package,
    PieChart,
    Pin,
    PinOff,
    Plus,
    Receipt,
    Search,
    Send,
    Settings,
    ShieldCheck,
    ShoppingBag,
    Store,
    TrendingUp,
    Truck,
    UserCog,
    UserRound,
    Users,
    Wallet,
    Wrench,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CommandPalette } from '@/components/ui/CommandPalette';
import { ToastProvider, useToast } from '@/components/ui/ToastProvider';
import type { SharedPageProps, SidebarCounts } from '@/types';

type WorkspaceKey = 'module' | 'users' | 'finance' | 'reports' | 'dispatch' | 'settings';
type DotTone = 'blue' | 'green' | 'amber' | 'violet' | 'rose' | 'gray';

interface NavLinkItem {
    id: string;
    label: string;
    href: string;
    dot: DotTone;
    count?: number;
    permission?: string;
    visible?: boolean;
    pinnable?: boolean;
}

interface NavGroup {
    id: string;
    label?: string;
    collapsible?: boolean;
    items: NavLinkItem[];
}

interface RailSection {
    id: string;
    label: string;
    subtitle: string;
    icon: ReactNode;
    showModuleBadge?: boolean;
    groups: NavGroup[];
}

const DOT_COLOR_CLASS: Record<DotTone, string> = {
    blue: 'bg-[#107980]',
    green: 'bg-[#1ab277]',
    amber: 'bg-[#e7a13d]',
    violet: 'bg-[#8a4af0]',
    rose: 'bg-[#ec1d5d]',
    gray: 'bg-[#9ea7b8]',
};

function moduleIconUrl(moduleType?: string | null, icon?: string | null): string | null {
    if (moduleType === 'grocery') return '/images/module-grocery.png';
    if (icon && icon.startsWith('http')) return icon;
    if (icon && icon.startsWith('/')) return icon;
    return null;
}

function AdminShellInner({
    children,
    title,
    subtitle,
    actions,
    pageIcon,
    forceCollapseSidebar = false,
}: {
    children: ReactNode;
    title?: string;
    subtitle?: string;
    actions?: ReactNode;
    pageIcon?: ReactNode;
    forceCollapseSidebar?: boolean;
}) {
    const page = usePage<SharedPageProps>();
    const { appName, auth, activeModule, modules, languages, siteDirection, sidebarCounts, flash } = page.props;
    const currentUrl = page.url;
    const currentPath = currentUrl.split('?')[0];
    const toast = useToast();

    const [compactMode, setCompactMode] = useState<boolean>(() => {
        if (forceCollapseSidebar) return true;
        if (typeof window !== 'undefined') {
            return window.localStorage.getItem('dp_v2_mode') === 'compact';
        }
        return false;
    });
    const [peekOpen, setPeekOpen] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [moduleMenuOpen, setModuleMenuOpen] = useState(false);
    const [langMenuOpen, setLangMenuOpen] = useState(false);
    const [profilePopOpen, setProfilePopOpen] = useState(false);
    const [bellOpen, setBellOpen] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [pendingOrdersCount, setPendingOrdersCount] = useState<number>(sidebarCounts?.pending ?? 0);
    const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
    const [pinnedIds, setPinnedIds] = useState<string[]>(() => {
        if (typeof window !== 'undefined') {
            try {
                const raw = window.localStorage.getItem('dp_v2_pins');
                return raw ? (JSON.parse(raw) as string[]) : [];
            } catch {
                return [];
            }
        }
        return [];
    });

    useEffect(() => {
        if (forceCollapseSidebar) {
            setCompactMode(true);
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

    useEffect(() => {
        const onDocClick = (e: MouseEvent) => {
            const target = e.target as HTMLElement | null;
            if (!target?.closest('[data-v2-popover]')) {
                setModuleMenuOpen(false);
                setLangMenuOpen(false);
                setBellOpen(false);
                setProfilePopOpen(false);
            }
        };
        document.addEventListener('click', onDocClick);
        return () => document.removeEventListener('click', onDocClick);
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
    const moduleName = activeModule?.module_name ?? 'Grocery Store';
    const counts: SidebarCounts = sidebarCounts ?? {
        all: 0,
        scheduled: 0,
        pending: 0,
        accepted: 0,
        processing: 0,
        item_on_the_way: 0,
        delivered: 0,
        canceled: 0,
        failed: 0,
        refunded: 0,
        offline_payments: 0,
        refund_requests: 0,
        pending_items: 0,
        pending_stores: 0,
        pending_dm: 0,
        unread_messages: 0,
    };

    const activeWorkspace: WorkspaceKey = useMemo(() => {
        if (
            currentPath.startsWith('/admin/users') ||
            currentPath.startsWith('/admin/pro-customer') ||
            currentPath.startsWith('/admin/message')
        ) {
            return 'users';
        }
        if (currentPath.startsWith('/admin/transactions/report') || currentPath.startsWith('/admin/report')) {
            return 'reports';
        }
        if (currentPath.startsWith('/admin/transactions') || currentPath.startsWith('/taxvat')) {
            return 'finance';
        }
        if (currentPath.startsWith('/admin/dispatch')) {
            return 'dispatch';
        }
        if (
            currentPath.startsWith('/admin/business-settings') ||
            currentPath.startsWith('/admin/delivery-management') ||
            currentPath.startsWith('/admin/landing-page')
        ) {
            return 'settings';
        }
        return 'module';
    }, [currentPath]);

    const workspaceSections: Record<WorkspaceKey, RailSection[]> = useMemo(
        () => ({
            module: [
                {
                    id: 'dashboard',
                    label: 'Dashboard',
                    subtitle: 'Module overview, key metrics, and quick links',
                    icon: <Gauge className="h-5 w-5" />,
                    showModuleBadge: true,
                    groups: [
                        {
                            id: 'dash-grp',
                            items: [{ id: 'dash-overview', label: 'Module overview', href: '/admin', dot: 'blue', permission: 'dashboard' }],
                        },
                    ],
                },
                {
                    id: 'sales',
                    label: 'Sales',
                    subtitle: 'POS, all order states, and refund management',
                    icon: <ShoppingBag className="h-5 w-5" />,
                    showModuleBadge: true,
                    groups: [
                        {
                            id: 'sl-pos',
                            label: 'POINT OF SALE',
                            collapsible: true,
                            items: [{ id: 'pos-new', label: 'New sale', href: '/admin/pos', dot: 'green', permission: 'pos', visible: !isParcel }],
                        },
                        {
                            id: 'sl-orders',
                            label: 'ORDERS',
                            collapsible: true,
                            items: isParcel
                                ? [
                                      { id: 'pa-all', label: 'All', href: '/admin/parcel/orders/all', dot: 'blue', count: counts.all, permission: 'parcel' },
                                      { id: 'pa-pen', label: 'Pending', href: '/admin/parcel/orders/pending', dot: 'amber', count: counts.pending, permission: 'parcel' },
                                      { id: 'pa-acc', label: 'Accepted', href: '/admin/parcel/orders/accepted', dot: 'blue', count: counts.accepted, permission: 'parcel' },
                                      { id: 'pa-prc', label: 'Processing', href: '/admin/parcel/orders/processing', dot: 'violet', count: counts.processing, permission: 'parcel' },
                                      { id: 'pa-otw', label: 'Order on the way', href: '/admin/parcel/orders/item_on_the_way', dot: 'amber', count: counts.item_on_the_way, permission: 'parcel' },
                                      { id: 'pa-del', label: 'Delivered', href: '/admin/parcel/orders/delivered', dot: 'green', count: counts.delivered, permission: 'parcel' },
                                      { id: 'pa-can', label: 'Canceled', href: '/admin/parcel/orders/canceled', dot: 'rose', count: counts.canceled, permission: 'parcel' },
                                      { id: 'pa-fail', label: 'Payment failed', href: '/admin/parcel/orders/failed', dot: 'rose', count: counts.failed, permission: 'parcel' },
                                      { id: 'pa-off', label: 'Offline payments', href: '/admin/order/offline/payment/list/all', dot: 'gray', count: counts.offline_payments, permission: 'order' },
                                  ]
                                : [
                                      { id: 'or-all', label: 'All', href: '/admin/order/list/all', dot: 'blue', count: counts.all, permission: 'order' },
                                      { id: 'or-sch', label: 'Scheduled', href: '/admin/order/list/scheduled', dot: 'violet', count: counts.scheduled, permission: 'order' },
                                      { id: 'or-pen', label: 'Pending', href: '/admin/order/list/pending', dot: 'amber', count: counts.pending, permission: 'order' },
                                      { id: 'or-acc', label: 'Accepted', href: '/admin/order/list/accepted', dot: 'blue', count: counts.accepted, permission: 'order' },
                                      { id: 'or-prc', label: 'Processing', href: '/admin/order/list/processing', dot: 'violet', count: counts.processing, permission: 'order' },
                                      { id: 'or-otw', label: 'Order on the way', href: '/admin/order/list/item_on_the_way', dot: 'amber', count: counts.item_on_the_way, permission: 'order' },
                                      { id: 'or-del', label: 'Delivered', href: '/admin/order/list/delivered', dot: 'green', count: counts.delivered, permission: 'order' },
                                      { id: 'or-can', label: 'Canceled', href: '/admin/order/list/canceled', dot: 'rose', count: counts.canceled, permission: 'order' },
                                      { id: 'or-fail', label: 'Payment failed', href: '/admin/order/list/failed', dot: 'rose', count: counts.failed, permission: 'order' },
                                      { id: 'or-ref', label: 'Refunded', href: '/admin/order/list/refunded', dot: 'rose', count: counts.refunded, permission: 'order' },
                                      { id: 'or-off', label: 'Offline payments', href: '/admin/order/offline/payment/list/all', dot: 'gray', count: counts.offline_payments, permission: 'order' },
                                  ],
                        },
                        {
                            id: 'sl-refunds',
                            label: 'REFUNDS',
                            collapsible: true,
                            items: [
                                { id: 'rf-req', label: 'Refund requests', href: '/admin/refund/requested', dot: 'amber', count: counts.refund_requests, permission: 'order', visible: !isParcel },
                            ],
                        },
                        {
                            id: 'sl-rx',
                            label: 'PRESCRIPTIONS',
                            collapsible: true,
                            items: [
                                { id: 'rx-req', label: 'Prescription Requests', href: '/admin/prescription-request', dot: 'violet', permission: 'prescription_request', visible: isPharmacy },
                            ],
                        },
                    ],
                },
                {
                    id: 'catalog',
                    label: 'Catalog',
                    subtitle: isParcel ? 'Parcel category configuration' : 'Categories, attributes, units, and items',
                    icon: <Package className="h-5 w-5" />,
                    showModuleBadge: true,
                    groups: [
                        {
                            id: 'cat-setup',
                            label: 'SETUP',
                            collapsible: true,
                            items: isParcel
                                ? [{ id: 'pa-cat', label: 'Parcel categories', href: '/admin/parcel/category', dot: 'blue', permission: 'parcel' }]
                                : [
                                      { id: 'cat-main', label: 'Categories', href: '/admin/category/add', dot: 'blue', permission: 'category' },
                                      { id: 'cat-sub', label: 'Subcategories', href: '/admin/category/add?position=1', dot: 'gray', permission: 'category' },
                                      { id: 'cat-store', label: 'Store categories', href: '/admin/store-category', dot: 'blue', permission: 'category' },
                                      { id: 'cat-attr', label: 'Attributes', href: '/admin/attribute', dot: 'violet', permission: 'category', visible: !isFood },
                                      { id: 'cat-units', label: 'Units', href: '/admin/unit', dot: 'amber', permission: 'category', visible: caps?.unit ?? true },
                                      { id: 'cat-brand', label: 'Brands', href: '/admin/brand', dot: 'rose', permission: 'category', visible: caps?.brand ?? false },
                                      { id: 'cat-addon', label: 'Addons', href: '/admin/addon', dot: 'green', permission: 'addon', visible: caps?.add_on ?? false },
                                      { id: 'cat-cc', label: 'Common conditions', href: '/admin/common-condition', dot: 'amber', permission: 'category', visible: caps?.common_condition ?? false },
                                      { id: 'cat-mf', label: 'Medicine Form', href: '/admin/medicine-form', dot: 'blue', permission: 'category', visible: isPharmacy },
                                  ],
                        },
                        {
                            id: 'cat-items',
                            label: isFood ? 'FOOD MANAGEMENT' : 'PRODUCT MANAGEMENT',
                            collapsible: true,
                            items: [
                                { id: 'is-add', label: 'Add new', href: '/admin/item/add-new', dot: 'green', permission: 'item', visible: !isParcel },
                                { id: 'is-list', label: 'Product list', href: '/admin/item/list', dot: 'blue', permission: 'item', visible: !isParcel },
                                { id: 'is-gal', label: 'Product gallery', href: '/admin/item/product-gallery', dot: 'violet', permission: 'item', visible: !isParcel && (caps?.product_gallery ?? true) },
                                { id: 'is-req', label: 'New item requests', href: '/admin/item/requested/item/view', dot: 'amber', count: counts.pending_items, permission: 'item', visible: !isParcel && !isPharmacy },
                                { id: 'is-rev', label: 'Item reviews', href: '/admin/item/reviews', dot: 'green', permission: 'item', visible: !isParcel },
                                { id: 'is-phm', label: 'Pharmacy master items', href: '/admin/pharmacy-item/list', dot: 'blue', permission: 'item', visible: isPharmacy },
                                { id: 'is-phr', label: 'Pharmacy approvals', href: '/admin/pharmacy-item/requests', dot: 'amber', permission: 'item', visible: isPharmacy },
                            ],
                        },
                    ],
                },
                {
                    id: 'vendors',
                    label: isFood ? 'Restaurants' : 'Stores',
                    subtitle: isFood ? 'Restaurants directory, onboarding, and bulk tools' : 'Stores directory, onboarding, and bulk tools',
                    icon: <Store className="h-5 w-5" />,
                    showModuleBadge: true,
                    groups: [
                        {
                            id: 'v-dir',
                            label: 'DIRECTORY',
                            collapsible: true,
                            items: [
                                { id: 'v-list', label: isFood ? 'Restaurants list' : 'Stores list', href: '/admin/store/list', dot: 'blue', permission: 'store', visible: !isParcel },
                                { id: 'v-add', label: isFood ? 'Add restaurant' : 'Add store', href: '/admin/store/add', dot: 'green', permission: 'store', visible: !isParcel },
                                { id: 'v-new', label: isFood ? 'New restaurants' : 'New stores', href: '/admin/store/pending-requests', dot: 'amber', count: counts.pending_stores, permission: 'store', visible: !isParcel },
                                { id: 'v-rec', label: 'Recommended stores', href: '/admin/store/recommended-store', dot: 'violet', permission: 'store', visible: !isParcel },
                            ],
                        },
                    ],
                },
                {
                    id: 'marketing',
                    label: 'Marketing',
                    subtitle: 'Campaigns, promotions, banners, and reels',
                    icon: <Megaphone className="h-5 w-5" />,
                    showModuleBadge: true,
                    groups: [
                        {
                            id: 'mk-camp',
                            label: 'CAMPAIGNS',
                            collapsible: true,
                            items: [
                                { id: 'mk-flash', label: 'Flash sales', href: '/admin/flash-sale/add-new', dot: 'rose', permission: 'campaign', visible: !isParcel },
                                { id: 'mk-basic', label: 'Basic campaigns', href: '/admin/campaign/basic/list', dot: 'blue', permission: 'campaign', visible: !isParcel },
                                { id: 'mk-item', label: 'Item campaigns', href: '/admin/campaign/item/list', dot: 'blue', permission: 'campaign', visible: !isParcel },
                            ],
                        },
                        {
                            id: 'mk-promo',
                            label: 'PROMOTIONS',
                            collapsible: true,
                            items: [
                                { id: 'mk-coup', label: 'Coupons', href: '/admin/coupon/add-new', dot: 'green', permission: 'coupon', visible: !isParcel },
                                { id: 'mk-bogo', label: 'BOGO offer', href: '/admin/bogo-offer', dot: 'green', permission: 'coupon', visible: !isParcel },
                                { id: 'mk-hh', label: 'Happy hour', href: '/admin/happy-hour', dot: 'amber', permission: 'coupon', visible: !isParcel },
                                { id: 'mk-bundle', label: 'Bundle package', href: '/admin/bundle', dot: 'green', permission: 'coupon', visible: !isParcel },
                                { id: 'mk-ad', label: 'Advertisements', href: '/admin/advertisement', dot: 'amber', permission: 'coupon', visible: !isParcel },
                            ],
                        },
                        {
                            id: 'mk-ban',
                            label: 'BANNERS & REELS',
                            collapsible: true,
                            items: [
                                { id: 'mk-bn', label: 'Banners', href: '/admin/banner/add-new', dot: 'blue', permission: 'banner' },
                                { id: 'mk-sb', label: 'Smart banners', href: '/admin/business-settings/zone/smart-banner', dot: 'violet', permission: 'banner' },
                                { id: 'mk-pn', label: 'Push notification', href: '/admin/notification/add-new', dot: 'rose', permission: 'notification' },
                                { id: 'mk-rl', label: 'Shoppable reels', href: '/admin/reels', dot: 'rose', permission: 'reels', visible: !isParcel },
                            ],
                        },
                    ],
                },
            ],
            users: [
                {
                    id: 'overview',
                    label: 'User overview',
                    subtitle: 'Users workspace overview, key metrics, and quick links',
                    icon: <Gauge className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'us-ov',
                            items: [{ id: 'us-dash', label: 'User overview', href: '/admin/users', dot: 'blue', permission: 'user_overview' }],
                        },
                    ],
                },
                {
                    id: 'customers',
                    label: 'Customers',
                    subtitle: 'Customers, wallet, loyalty points, cashback & chat',
                    icon: <UserRound className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'cu-dir',
                            label: 'CUSTOMERS & REWARDS',
                            collapsible: true,
                            items: [
                                { id: 'cu-list', label: 'Customer list', href: '/admin/users/customer/list', dot: 'blue', permission: 'customer_management' },
                                { id: 'cu-wal', label: 'Add fund / Wallet', href: '/admin/users/customer/wallet/add-fund', dot: 'green', permission: 'customer_wallet' },
                                { id: 'cu-bon', label: 'Wallet bonus', href: '/admin/users/customer/wallet/bonus', dot: 'amber', permission: 'customer_wallet' },
                                { id: 'cu-loy', label: 'Loyalty points', href: '/admin/users/customer/loyalty-point/report', dot: 'violet', permission: 'customer_loyalty_point' },
                                { id: 'cu-cb', label: 'CashBack offers', href: '/admin/users/cashback', dot: 'green', permission: 'cashback' },
                            ],
                        },
                        {
                            id: 'cu-pro',
                            label: 'PRO CUSTOMER & SUPPORT',
                            collapsible: true,
                            items: [
                                { id: 'cu-pplan', label: 'ProCustomer plans', href: '/admin/pro-customer/plan', dot: 'violet', permission: 'pro_customer_subscription' },
                                { id: 'cu-plist', label: 'ProCustomer subscribers', href: '/admin/pro-customer/list', dot: 'blue', permission: 'customer_management' },
                                { id: 'cu-chat', label: 'Live chat', href: '/admin/message/list', dot: 'green', count: counts.unread_messages, permission: 'customer_management' },
                                { id: 'cu-msg', label: 'Contact messages', href: '/admin/users/contact/contact-list', dot: 'gray', permission: 'customer_management' },
                            ],
                        },
                    ],
                },
                {
                    id: 'vendors',
                    label: 'Vendor accounts',
                    subtitle: 'Vendor owners and account credentials',
                    icon: <Store className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'va-list',
                            items: [{ id: 'va-vendors', label: 'Vendor accounts list', href: '/admin/users/vendor/list', dot: 'blue', permission: 'store' }],
                        },
                    ],
                },
                {
                    id: 'delivery',
                    label: 'Deliveryman management',
                    subtitle: 'Panel-managed delivery fleet and onboarding',
                    icon: <Bike className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'dm-dir',
                            label: 'PANEL FLEET',
                            collapsible: true,
                            items: [
                                { id: 'dm-list', label: 'Deliverymen list', href: '/admin/users/delivery-man/list', dot: 'blue', permission: 'deliveryman' },
                                { id: 'dm-add', label: 'Add deliveryman', href: '/admin/users/delivery-man/add', dot: 'green', permission: 'deliveryman' },
                                { id: 'dm-new', label: 'Pending applications', href: '/admin/users/delivery-man/new', dot: 'amber', count: counts.pending_dm, permission: 'deliveryman' },
                                { id: 'dm-rev', label: 'Deliveryman reviews', href: '/admin/users/delivery-man/reviews/list', dot: 'violet', permission: 'deliveryman' },
                            ],
                        },
                    ],
                },
                {
                    id: 'staff',
                    label: 'Employee & RBAC',
                    subtitle: 'Admin roles and staff permissions',
                    icon: <Users className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'st-dir',
                            label: 'ADMIN STAFF',
                            collapsible: true,
                            items: [
                                { id: 'st-role', label: 'Custom roles', href: '/admin/users/custom-role/create', dot: 'violet', permission: 'employee' },
                                { id: 'st-emp', label: 'Admin employees', href: '/admin/users/employee/list', dot: 'blue', permission: 'employee' },
                            ],
                        },
                    ],
                },
            ],
            finance: [
                {
                    id: 'withdraws',
                    label: 'Withdraw management',
                    subtitle: 'Vendor and deliveryman withdraw requests',
                    icon: <HandCoins className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'fw-ov',
                            items: [{ id: 'fw-dash', label: 'Finance overview', href: '/admin/transactions', dot: 'blue', permission: 'dashboard' }],
                        },
                        {
                            id: 'fw-req',
                            label: 'WITHDRAW REQUESTS',
                            collapsible: true,
                            items: [
                                { id: 'wd-vendor', label: 'Vendor withdraw requests', href: '/admin/transactions/store/withdraw_list', dot: 'amber', permission: 'withdraw_list' },
                                { id: 'wd-dm', label: 'Deliveryman withdraw requests', href: '/admin/transactions/delivery-man/withdraw_list', dot: 'amber', permission: 'withdraw_list' },
                            ],
                        },
                    ],
                },
                {
                    id: 'disbursements',
                    label: 'Auto disbursements',
                    subtitle: 'Scheduled payout batches and settlements',
                    icon: <Send className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'db-grp',
                            label: 'DISBURSEMENT BATCHES',
                            collapsible: true,
                            items: [
                                { id: 'db-store', label: 'Store disbursements', href: '/admin/transactions/store-disbursement/list', dot: 'blue', permission: 'disbursement' },
                                { id: 'db-dm', label: 'DM disbursements', href: '/admin/transactions/dm-disbursement/list', dot: 'green', permission: 'disbursement' },
                            ],
                        },
                    ],
                },
                {
                    id: 'cash',
                    label: 'Cash operations',
                    subtitle: 'Cash collection, DM payouts & withdraw methods',
                    icon: <Banknote className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'cs-grp',
                            label: 'CASH & PAYOUTS',
                            collapsible: true,
                            items: [
                                { id: 'cs-col', label: 'Collect cash', href: '/admin/transactions/account-transaction', dot: 'green', permission: 'collect_cash' },
                                { id: 'cs-pay', label: 'Pay DM earnings', href: '/admin/transactions/provide-deliveryman-earnings', dot: 'blue', permission: 'provide_dm_earning' },
                                { id: 'cs-mth', label: 'Withdrawal methods', href: '/admin/transactions/withdraw-method/list', dot: 'gray', permission: 'withdraw_method' },
                            ],
                        },
                    ],
                },
                {
                    id: 'tax',
                    label: 'Tax & compliance',
                    subtitle: 'GST / VAT rules and system tax setup',
                    icon: <Receipt className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'tx-grp',
                            label: 'TAX ENGINE',
                            collapsible: true,
                            items: [
                                { id: 'tx-rates', label: 'Tax / VAT rates', href: '/taxvat/get-taxvat-data', dot: 'violet', permission: 'system_tax' },
                                { id: 'tx-sys', label: 'System tax setup', href: '/taxvat/system-taxvat', dot: 'blue', permission: 'system_tax' },
                            ],
                        },
                    ],
                },
            ],
            reports: [
                {
                    id: 'transaction',
                    label: 'Transactions & tax',
                    subtitle: 'Day-wise statement and GST/VAT compliance reports',
                    icon: <FileText className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'rp-tr',
                            label: 'LEDGER & TAX',
                            collapsible: true,
                            items: [
                                { id: 'rp-day', label: 'Day-wise transactions', href: '/admin/transactions/report/day-wise-report', dot: 'blue', permission: 'report' },
                                { id: 'rp-tax', label: 'Admin tax report', href: '/admin/transactions/report/get-tax-report', dot: 'violet', permission: 'admin_text_module' },
                                { id: 'rp-vat', label: 'Vendor VAT report', href: '/admin/transactions/report/vendor-wise-taxes', dot: 'amber', permission: 'vendor_vat_report' },
                            ],
                        },
                    ],
                },
                {
                    id: 'earning',
                    label: 'Earnings',
                    subtitle: 'Admin, store, and deliveryman earning breakdowns',
                    icon: <TrendingUp className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'rp-ea',
                            label: 'EARNING REPORTS',
                            collapsible: true,
                            items: [
                                { id: 'rp-eadm', label: 'Admin earnings', href: '/admin/transactions/report/admin-earning-report', dot: 'green', permission: 'earning_report' },
                                { id: 'rp-eastr', label: 'Store earnings', href: '/admin/transactions/report/store-earning-report', dot: 'blue', permission: 'earning_report' },
                                { id: 'rp-eadm2', label: 'DM earnings', href: '/admin/transactions/report/deliveryman-earning-report', dot: 'amber', permission: 'earning_report' },
                            ],
                        },
                    ],
                },
                {
                    id: 'sales',
                    label: 'Sales & stock',
                    subtitle: 'Order sales, item performance & low stock alerts',
                    icon: <BarChart3 className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'rp-sl',
                            label: 'SALES & PERFORMANCE',
                            collapsible: true,
                            items: [
                                { id: 'rp-ord', label: 'Order sales', href: '/admin/transactions/report/order-report', dot: 'blue', permission: 'sales_report' },
                                { id: 'rp-itm', label: 'Item-wise sales', href: '/admin/transactions/report/item-wise-report', dot: 'green', permission: 'performance_report' },
                                { id: 'rp-str', label: 'Store summary', href: '/admin/transactions/report/store-summary-report', dot: 'violet', permission: 'performance_report' },
                                { id: 'rp-low', label: 'Low stock report', href: '/admin/transactions/report/low-stock-report', dot: 'rose', permission: 'report' },
                            ],
                        },
                    ],
                },
                {
                    id: 'payout',
                    label: 'Expenses & payouts',
                    subtitle: 'Campaign expense & disbursement analytics',
                    icon: <Wallet className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'rp-py',
                            label: 'PAYOUT ANALYTICS',
                            collapsible: true,
                            items: [
                                { id: 'rp-exp', label: 'Expense report', href: '/admin/transactions/report/expense-report', dot: 'amber', permission: 'expense_report' },
                                { id: 'rp-disb', label: 'Disbursement report', href: '/admin/transactions/report/disbursement-report', dot: 'blue', permission: 'disbursement_report' },
                            ],
                        },
                    ],
                },
            ],
            dispatch: [
                {
                    id: 'dispatch-overview',
                    label: 'Dispatch Dashboard',
                    subtitle: 'Live overview of dispatch operations',
                    icon: <LayoutDashboard className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'dp-ov',
                            label: 'OVERVIEW',
                            collapsible: true,
                            items: [
                                { id: 'dp-dash', label: 'Dispatch overview', href: '/admin/dispatch', dot: 'blue', permission: 'dispatch' },
                                { id: 'dp-queue', label: 'Active orders queue', href: '/admin/dispatch/list/all', dot: 'amber', permission: 'dispatch' },
                            ],
                        },
                    ],
                },
            ],
            settings: [
                {
                    id: 'biz',
                    label: 'Business setup',
                    subtitle: 'General business, order, DM & zone setup',
                    icon: <Briefcase className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'st-bz',
                            label: 'CORE SETTINGS',
                            collapsible: true,
                            items: [
                                { id: 'bs-gen', label: 'Business settings', href: '/admin/business-settings/business-setup', dot: 'blue', permission: 'settings' },
                                { id: 'bs-ord', label: 'Order & refund settings', href: '/admin/business-settings/business-setup/order', dot: 'amber', permission: 'settings' },
                                { id: 'bs-dm', label: 'Deliveryman settings', href: '/admin/business-settings/business-setup/deliveryman', dot: 'green', permission: 'settings' },
                                { id: 'bs-zone', label: 'Zones & polygons', href: '/admin/business-settings/zone', dot: 'violet', permission: 'settings' },
                                { id: 'bs-can', label: 'Cancel & refund reasons', href: '/admin/business-settings/order-cancel-reasons', dot: 'rose', permission: 'settings' },
                            ],
                        },
                    ],
                },
                {
                    id: 'delivery',
                    label: 'Delivery management',
                    subtitle: 'Singapore areas, zip codes, 9-step charges, ETA & surge',
                    icon: <Truck className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'dl-sg',
                            label: 'SINGAPORE LOGISTICS',
                            collapsible: true,
                            items: [
                                { id: 'dl-rule', label: 'Delivery rules', href: '/admin/delivery-management/delivery-rule', dot: 'blue', permission: 'settings' },
                                { id: 'dl-area', label: 'Singapore areas', href: '/admin/delivery-management/area', dot: 'green', permission: 'settings' },
                                { id: 'dl-zip', label: 'Postal / Zip codes', href: '/admin/delivery-management/zip-code', dot: 'amber', permission: 'settings' },
                                { id: 'dl-eta', label: 'ETA configurations', href: '/admin/delivery-management/eta', dot: 'violet', permission: 'settings' },
                                { id: 'dl-surge', label: 'Surge pricing', href: '/admin/delivery-management/surge-price', dot: 'rose', permission: 'settings' },
                                { id: 'dl-free', label: 'Free delivery', href: '/admin/delivery-management/free-delivery', dot: 'green', permission: 'settings' },
                                { id: 'dl-tier', label: 'Speed tiers', href: '/admin/delivery-management/additional-charge', dot: 'blue', permission: 'settings' },
                                { id: 'dl-veh', label: 'Vehicle categories', href: '/admin/delivery-management/vehicle', dot: 'gray', permission: 'settings' },
                            ],
                        },
                    ],
                },
                {
                    id: 'mods',
                    label: 'Business modules',
                    subtitle: 'Modules & subscription packages',
                    icon: <Boxes className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'md-grp',
                            label: 'MODULES & PLANS',
                            collapsible: true,
                            items: [
                                { id: 'md-list', label: 'Business modules', href: '/admin/business-settings/module', dot: 'blue', permission: 'module' },
                                { id: 'md-sub', label: 'Subscription packages', href: '/admin/business-settings/subscription/subscription-package', dot: 'violet', permission: 'subscription' },
                            ],
                        },
                    ],
                },
                {
                    id: 'int',
                    label: '3rd Party & AI',
                    subtitle: 'Gateways, offline payments, ERP tokens & OpenAI',
                    icon: <Layers className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'in-grp',
                            label: 'INTEGRATIONS',
                            collapsible: true,
                            items: [
                                { id: 'in-pay', label: 'Third-party & gateways', href: '/admin/business-settings/third-party/payment-method', dot: 'blue', permission: 'third_party-ms' },
                                { id: 'in-map', label: 'Map APIs, S3 & reCAPTCHA', href: '/admin/business-settings/third-party/config-setup', dot: 'green', permission: 'third_party-ms' },
                                { id: 'in-off', label: 'Offline payment methods', href: '/admin/business-settings/offline-payment', dot: 'amber', permission: 'settings' },
                                { id: 'in-erp', label: 'ERP integration & tokens', href: '/admin/business-settings/third-party/integration', dot: 'green', permission: 'third_party-ms' },
                                { id: 'in-ai', label: 'OpenAI & AI auto-fill', href: '/admin/business-settings/open-ai', dot: 'violet', permission: 'third_party-ms' },
                                { id: 'in-not', label: 'Email & notification gates', href: '/admin/business-settings/third-party/notification-setup', dot: 'rose', permission: 'notification_setup' },
                            ],
                        },
                    ],
                },
                {
                    id: 'pages',
                    label: 'CMS & system',
                    subtitle: 'Pages, SEO, languages, login URLs & backups',
                    icon: <Wrench className="h-5 w-5" />,
                    groups: [
                        {
                            id: 'pg-cms',
                            label: 'CONTENT & SEO',
                            collapsible: true,
                            items: [
                                { id: 'pg-leg', label: 'Legal & business pages', href: '/admin/business-settings/pages/business-page', dot: 'blue', permission: 'business_pages' },
                                { id: 'pg-seo', label: 'SEO & social media', href: '/admin/business-settings/seo-settings', dot: 'green', permission: 'seo' },
                            ],
                        },
                        {
                            id: 'pg-sys',
                            label: 'SYSTEM & DIAGNOSTICS',
                            collapsible: true,
                            items: [
                                { id: 'sy-lng', label: 'Languages', href: '/admin/business-settings/language', dot: 'blue', permission: 'system_config' },
                                { id: 'sy-log', label: 'Login URLs & auth', href: '/admin/business-settings/login-url-setup', dot: 'amber', permission: 'login_setup' },
                                { id: 'sy-fm', label: 'File manager', href: '/admin/business-settings/file-manager', dot: 'violet', permission: 'gallery' },
                                { id: 'sy-db', label: 'DB backup & clean', href: '/admin/business-settings/database/backup', dot: 'rose', permission: 'database_backup' },
                            ],
                        },
                    ],
                },
            ],
        }),
        [isParcel, isPharmacy, isFood, caps, counts],
    );

    const visibleSections = useMemo(() => {
        return workspaceSections[activeWorkspace]
            .map((sec) => ({
                ...sec,
                groups: sec.groups
                    .map((g) => ({
                        ...g,
                        items: g.items.filter((i) => i.visible !== false && can(i.permission)),
                    }))
                    .filter((g) => g.items.length > 0),
            }))
            .filter((sec) => sec.groups.length > 0);
    }, [workspaceSections, activeWorkspace, auth.permissions]);

    const detectedSectionId = useMemo(() => {
        for (const sec of visibleSections) {
            for (const g of sec.groups) {
                for (const item of g.items) {
                    const itemPath = item.href.split('?')[0];
                    if (itemPath === '/admin' || itemPath === '/admin/users' || itemPath === '/admin/transactions' || itemPath === '/admin/dispatch') {
                        if (currentPath === itemPath) return sec.id;
                    } else if (currentPath.startsWith(itemPath)) {
                        return sec.id;
                    }
                }
            }
        }
        return visibleSections[0]?.id ?? 'dashboard';
    }, [visibleSections, currentPath]);

    const [selectedSectionId, setSelectedSectionId] = useState<string>(detectedSectionId);

    useEffect(() => {
        setSelectedSectionId(detectedSectionId);
    }, [detectedSectionId]);

    const activeSection = visibleSections.find((s) => s.id === selectedSectionId) ?? visibleSections[0];

    const workspaceTabs: Array<{ key: WorkspaceKey; label: string; href: string; icon: ReactNode }> = [
        { key: 'module', label: 'Module', href: '/admin', icon: <Blocks className="h-4 w-4" /> },
        { key: 'users', label: 'Users', href: '/admin/users', icon: <UserRound className="h-4 w-4" /> },
        { key: 'finance', label: 'Finance', href: '/admin/transactions', icon: <Coins className="h-4 w-4" /> },
        { key: 'reports', label: 'Reports', href: '/admin/transactions/report/day-wise-report', icon: <PieChart className="h-4 w-4" /> },
        { key: 'dispatch', label: 'Dispatch', href: '/admin/dispatch', icon: <MapPinned className="h-4 w-4" /> },
        { key: 'settings', label: 'Settings', href: '/admin/business-settings/business-setup', icon: <Settings className="h-4 w-4" /> },
    ];

    const toggleCompact = () => {
        const next = !compactMode;
        setCompactMode(next);
        setPeekOpen(false);
        window.localStorage.setItem('dp_v2_mode', next ? 'compact' : 'pinned');
    };

    const toggleGroup = (id: string) => {
        setCollapsedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const togglePin = (id: string) => {
        setPinnedIds((prev) => {
            const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
            window.localStorage.setItem('dp_v2_pins', JSON.stringify(next));
            return next;
        });
    };

    const handleModuleSwitch = (moduleId: number) => {
        setModuleMenuOpen(false);
        router.visit(`${currentPath}?module_id=${moduleId}`);
    };

    const toggleDirection = () => {
        const next = siteDirection === 'rtl' ? 'ltr' : 'rtl';
        router.post('/admin/business-settings/site_direction', { direction: next }, { preserveScroll: true });
    };

    const toggleFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen?.().catch(() => {});
            setIsFullscreen(true);
        } else {
            document.exitFullscreen?.().catch(() => {});
            setIsFullscreen(false);
        }
    };

    const isItemActive = (href: string): boolean => {
        const hrefPath = href.split('?')[0];
        if (href.includes('?')) {
            return currentUrl === href;
        }
        if (
            hrefPath === '/admin' ||
            hrefPath === '/admin/users' ||
            hrefPath === '/admin/transactions' ||
            hrefPath === '/admin/dispatch' ||
            hrefPath === '/admin/business-settings/business-setup'
        ) {
            return currentPath === hrefPath;
        }
        return currentPath.startsWith(hrefPath);
    };

    const initials = `${(auth.user?.f_name?.[0] ?? 'M').toUpperCase()}${(auth.user?.l_name?.[0] ?? 'A').toUpperCase()}`;
    const activeModImg = moduleIconUrl(activeModule?.module_type, null);
    const allItemsInSection = activeSection ? activeSection.groups.flatMap((g) => g.items) : [];
    const pinnedItems = allItemsInSection.filter((item) => pinnedIds.includes(item.id));
    const panelVisible = !compactMode || peekOpen;
    const contentLeftOffset = compactMode ? 'lg:pl-[64px]' : 'lg:pl-[314px]';

    return (
        <div className="min-h-screen bg-[#f7faf8] text-[#1a2420]" dir={siteDirection}>
            <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

            {/* ================= V2 TOPBAR (56px Fixed) ================= */}
            <header className="fixed inset-x-0 top-0 z-40 flex h-[56px] items-center gap-2 border-b border-[#eaeeec] bg-white px-4">
                {/* Brand Logo */}
                <Link href="/admin" className="flex shrink-0 items-center pr-1" title={appName}>
                    <img src="/images/dawood-logo.webp" alt={appName} className="h-[32px] w-auto object-contain" />
                </Link>

                {/* Mobile drawer toggle */}
                <button
                    type="button"
                    onClick={() => setMobileOpen(!mobileOpen)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420] lg:hidden"
                    aria-label="Toggle navigation drawer"
                >
                    <Menu className="h-[18px] w-[18px]" />
                </button>

                {/* Desktop collapse toggle (exact V2 rail+chevron SVG glyph) */}
                <button
                    type="button"
                    onClick={toggleCompact}
                    title={compactMode ? 'Expand sidebar' : 'Collapse sidebar'}
                    aria-label={compactMode ? 'Expand sidebar' : 'Collapse sidebar'}
                    className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg text-[#4f5a54] transition-colors hover:bg-[#f0f3f1] hover:text-[#1a2420] lg:grid"
                >
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M4 5v14" className="opacity-55" />
                        <g className={`transition-transform duration-300 origin-center ${compactMode ? 'rotate-180' : ''}`}>
                            <path d="M13 8l-4 4 4 4" />
                            <path d="M19 8l-4 4 4 4" />
                        </g>
                    </svg>
                </button>

                {/* Horizontal Workspace Tabs */}
                <nav aria-label="Workspaces" className="ml-2 hidden h-[56px] shrink-0 items-center gap-0.5 md:flex">
                    {workspaceTabs.map((tab) => {
                        const isActive = activeWorkspace === tab.key;
                        return (
                            <Link
                                key={tab.key}
                                href={tab.href}
                                className={`relative flex h-[56px] items-center gap-1.5 whitespace-nowrap px-3.5 text-[13px] font-medium transition-colors ${
                                    isActive
                                        ? 'bg-[#e3f1f2] text-[#006161]'
                                        : 'text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420]'
                                }`}
                            >
                                <span className="shrink-0">{tab.icon}</span>
                                <span>{tab.label}</span>
                                {tab.key === 'module' && isActive && (
                                    <span className="ml-1 inline-block max-w-[140px] truncate rounded-[5px] border border-[#9cd0d3] bg-white px-1.5 py-[1px] text-[10px] font-semibold text-[#006161]">
                                        {moduleName}
                                    </span>
                                )}
                                {isActive && (
                                    <span className="absolute bottom-0 left-3.5 right-3.5 h-[3px] rounded-t-[2px] bg-[#107980]" />
                                )}
                            </Link>
                        );
                    })}
                </nav>

                <div className="min-w-[8px] flex-1" />

                {/* Search by keyword + Ctrl+K */}
                <button
                    type="button"
                    onClick={() => setPaletteOpen(true)}
                    className="hidden h-[34px] w-[260px] shrink items-center gap-2 rounded-lg border border-[#eaeeec] bg-[#f7faf8] px-2.5 text-[#4f5a54] transition hover:border-[#107980] hover:bg-white hover:shadow-[0_0_0_3px_#e3f1f2] sm:flex"
                >
                    <Search className="h-[15px] w-[15px] shrink-0 text-[#818c87]" />
                    <span className="flex-1 truncate text-left text-[13px] text-[#818c87]">Search by keyword</span>
                    <kbd className="rounded border border-b-2 border-[#eaeeec] bg-white px-1.5 py-[1px] text-[11px] text-[#818c87]">
                        Ctrl+K
                    </kbd>
                </button>

                {/* Topbar Icon Actions */}
                <div className="flex shrink-0 items-center gap-0.5">
                    <button
                        type="button"
                        onClick={() => setPaletteOpen(true)}
                        className="grid h-[34px] w-[34px] place-items-center rounded-lg text-[#4f5a54] hover:bg-[#f0f3f1] sm:hidden"
                        aria-label="Search"
                    >
                        <Search className="h-[17px] w-[17px]" />
                    </button>

                    {/* Language Popover */}
                    <div className="relative" data-v2-popover>
                        <button
                            type="button"
                            onClick={() => {
                                setLangMenuOpen(!langMenuOpen);
                                setBellOpen(false);
                                setModuleMenuOpen(false);
                            }}
                            aria-label="Language & Direction"
                            className="grid h-[34px] w-[34px] place-items-center rounded-lg text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420]"
                        >
                            <Languages className="h-[18px] w-[18px]" />
                        </button>
                        {langMenuOpen && (
                            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-[230px] rounded-xl border border-[#eaeeec] bg-white p-1.5 shadow-[0_12px_32px_rgba(15,40,30,0.12)]">
                                <div className="mb-1 border-b border-[#eaeeec] px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#818c87]">
                                    Language
                                </div>
                                {languages.map((l) => (
                                    <button
                                        key={l.code}
                                        type="button"
                                        onClick={() => setLangMenuOpen(false)}
                                        className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] text-[#1a2420] hover:bg-[#f0f3f1]"
                                    >
                                        <span className="inline-flex min-w-[36px] items-center justify-center rounded-md bg-[#f0f3f1] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#818c87]">
                                            {l.code}
                                        </span>
                                        <span className="truncate font-medium">{l.label}</span>
                                    </button>
                                ))}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setLangMenuOpen(false);
                                        toggleDirection();
                                    }}
                                    className="mt-1 flex w-full items-center gap-2 rounded-lg border-t border-[#eaeeec] px-2.5 py-2 text-[12px] font-medium text-[#107980] hover:bg-[#e3f1f2]"
                                >
                                    <Globe className="h-3.5 w-3.5" />
                                    Switch Direction ({siteDirection.toUpperCase()})
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Messages */}
                    <Link
                        href="/admin/message/list"
                        aria-label="Messages"
                        className="relative grid h-[34px] w-[34px] place-items-center rounded-lg text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420]"
                    >
                        <MessageSquare className="h-[18px] w-[18px]" />
                        {counts.unread_messages > 0 && (
                            <span className="absolute right-0.5 top-0.5 rounded-full bg-[#ec1d5d] px-1.5 text-[10px] font-semibold leading-[1.3] text-white">
                                {counts.unread_messages}
                            </span>
                        )}
                    </Link>

                    {/* Bell Notifications */}
                    <div className="relative" data-v2-popover>
                        <button
                            type="button"
                            onClick={() => {
                                setBellOpen(!bellOpen);
                                setLangMenuOpen(false);
                                setModuleMenuOpen(false);
                            }}
                            aria-label="Order notifications"
                            className="relative grid h-[34px] w-[34px] place-items-center rounded-lg text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420]"
                        >
                            <Bell className="h-[18px] w-[18px]" />
                            {pendingOrdersCount > 0 && (
                                <span className="absolute right-0.5 top-0.5 rounded-full bg-[#ec1d5d] px-1.5 text-[10px] font-semibold leading-[1.3] text-white">
                                    {pendingOrdersCount}
                                </span>
                            )}
                        </button>
                        {bellOpen && (
                            <div className="absolute right-0 top-[calc(100%+8px)] z-50 w-64 rounded-xl border border-[#eaeeec] bg-white p-3.5 text-xs shadow-[0_12px_32px_rgba(15,40,30,0.12)]">
                                <p className="font-semibold text-[#1a2420]">Pending Orders</p>
                                <p className="mt-1 text-[#4f5a54]">
                                    {pendingOrdersCount} order(s) waiting for confirmation or dispatch.
                                </p>
                                <Link
                                    href="/admin/order/list/pending"
                                    onClick={() => setBellOpen(false)}
                                    className="mt-2.5 inline-flex items-center gap-1 font-semibold text-[#107980] hover:underline"
                                >
                                    Open pending queue <ChevronRight className="h-3.5 w-3.5" />
                                </Link>
                            </div>
                        )}
                    </div>

                    {/* Fullscreen Toggle */}
                    <button
                        type="button"
                        onClick={toggleFullscreen}
                        title={isFullscreen ? 'Exit fullscreen' : 'Toggle fullscreen (F11)'}
                        aria-label="Toggle fullscreen"
                        className="hidden h-[34px] w-[34px] place-items-center rounded-lg text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420] lg:grid"
                    >
                        {isFullscreen ? <Minimize2 className="h-[17px] w-[17px]" /> : <Maximize2 className="h-[17px] w-[17px]" />}
                    </button>
                </div>

                {/* Module Switcher Pill (Right) */}
                {modules.length > 0 && (
                    <div className="relative" data-v2-popover>
                        <button
                            type="button"
                            onClick={() => {
                                setModuleMenuOpen(!moduleMenuOpen);
                                setLangMenuOpen(false);
                                setBellOpen(false);
                            }}
                            className="v2-module-switcher"
                        >
                            <span className="grid h-[28px] w-[28px] shrink-0 place-items-center overflow-hidden rounded-[7px] border border-[#9cd0d3] bg-white p-0.5 text-[#107980]">
                                {activeModImg ? (
                                    <img src={activeModImg} alt="" className="h-full w-full object-contain" />
                                ) : (
                                    <Blocks className="h-4 w-4" />
                                )}
                            </span>
                            <span className="hidden max-w-[160px] truncate sm:inline">{moduleName}</span>
                            <ChevronDown className="h-[14px] w-[14px] shrink-0 text-[#107980]" />
                        </button>

                        {moduleMenuOpen && (
                            <div className="fixed right-4 top-[52px] z-50 w-[340px] rounded-[14px] border border-[#eaeeec] bg-white p-3.5 shadow-[0_12px_32px_rgba(15,40,30,0.12)]">
                                <h4 className="text-[13px] font-bold text-[#1a2420]">Modules section</h4>
                                <p className="mb-2.5 text-[11px] text-[#818c87]">
                                    Select module &amp; monitor your business module wise
                                </p>
                                <div className="grid grid-cols-3 gap-2">
                                    {modules.map((mod) => {
                                        const isCurrent = activeModule?.id === mod.id;
                                        const modImg = moduleIconUrl(mod.module_type, mod.icon);
                                        return (
                                            <button
                                                key={mod.id}
                                                type="button"
                                                onClick={() => handleModuleSwitch(mod.id)}
                                                className={`flex flex-col items-center gap-1.5 rounded-[10px] border px-1.5 pb-2.5 pt-3.5 text-center text-[12px] font-medium transition ${
                                                    isCurrent
                                                        ? 'border-[#107980] bg-[#e3f1f2] text-[#006161] shadow-[0_4px_10px_rgba(2,135,91,0.18)]'
                                                        : 'border-[#eaeeec] bg-white text-[#1a2420] hover:border-[#d4dad6] hover:bg-[#f0f3f1]'
                                                }`}
                                            >
                                                <div
                                                    className={`grid h-10 w-10 place-items-center overflow-hidden rounded-[10px] border p-1 ${
                                                        isCurrent ? 'border-[#107980] bg-[#e3f1f2]' : 'border-[#eaeeec] bg-white'
                                                    }`}
                                                >
                                                    {modImg ? (
                                                        <img src={modImg} alt="" className="h-full w-full object-contain" />
                                                    ) : (
                                                        <Store className="h-5 w-5 text-[#107980]" />
                                                    )}
                                                </div>
                                                <span className="line-clamp-1">{mod.module_name}</span>
                                            </button>
                                        );
                                    })}
                                    {can('module') && (
                                        <Link
                                            href="/admin/business-settings/module"
                                            onClick={() => setModuleMenuOpen(false)}
                                            className="flex flex-col items-center gap-1.5 rounded-[10px] border border-[#eaeeec] bg-white px-1.5 pb-2.5 pt-3.5 text-center text-[12px] font-medium text-[#1a2420] transition hover:border-[#d4dad6] hover:bg-[#f0f3f1]"
                                        >
                                            <div className="grid h-10 w-10 place-items-center rounded-[10px] border border-[#eaeeec] bg-white text-[#107980]">
                                                <Plus className="h-5 w-5" />
                                            </div>
                                            <span>Add</span>
                                        </Link>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </header>

            {/* Mobile Drawer Backdrop */}
            {mobileOpen && (
                <div className="fixed inset-0 z-30 bg-black/30 lg:hidden" onClick={() => setMobileOpen(false)} />
            )}

            {/* ================= V2 LEFT SHELL (64px Rail + 250px Panel) ================= */}
            <aside
                onMouseLeave={() => compactMode && setPeekOpen(false)}
                className={`fixed bottom-0 left-0 top-[56px] z-30 flex transition-transform duration-200 lg:translate-x-0 ${
                    mobileOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                {/* 64px Icon Rail */}
                <div
                    className={`flex h-full w-[64px] flex-none flex-col items-center border-r border-[#eaeeec] pb-3 pt-3.5 ${
                        activeWorkspace === 'module' ? 'v2-rail--module' : 'bg-white'
                    }`}
                >
                    <div className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-1">
                        {visibleSections.map((sec) => {
                            const isSecActive = activeSection?.id === sec.id;
                            const hasPins = sec.groups.some((g) => g.items.some((i) => pinnedIds.includes(i.id)));
                            return (
                                <button
                                    key={sec.id}
                                    type="button"
                                    title={sec.label}
                                    aria-label={sec.label}
                                    onMouseEnter={() => compactMode && (setSelectedSectionId(sec.id), setPeekOpen(true))}
                                    onClick={() => {
                                        setSelectedSectionId(sec.id);
                                        if (compactMode) {
                                            setPeekOpen(true);
                                        }
                                    }}
                                    className={`relative grid h-[44px] w-[48px] shrink-0 place-items-center rounded-[10px] transition-all ${
                                        isSecActive
                                            ? 'bg-[#006161] text-white shadow-[0_6px_14px_rgba(1,102,74,0.34)]'
                                            : 'text-[#4f5a54] hover:bg-[#f0f3f1] hover:text-[#1a2420]'
                                    }`}
                                >
                                    {sec.icon}
                                    {hasPins && (
                                        <span className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full border-2 border-white bg-[#107980]" />
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* Bottom Rail Avatar -> Profile Popover */}
                    <div className="mt-auto flex w-full flex-col items-center border-t border-[#eaeeec] pb-1 pt-2.5" data-v2-popover>
                        <button
                            type="button"
                            onClick={() => setProfilePopOpen(!profilePopOpen)}
                            aria-label={auth.user?.f_name ?? 'Admin'}
                            className="grid h-[32px] w-[32px] place-items-center rounded-full bg-gradient-to-br from-[#02875b] to-[#1ab277] text-[12px] font-semibold text-white shadow-[0_2px_6px_rgba(2,135,91,0.25)]"
                        >
                            {initials}
                        </button>

                        {profilePopOpen && (
                            <div className="fixed bottom-3.5 left-[72px] z-50 min-w-[240px] rounded-xl border border-[#eaeeec] bg-white p-2 shadow-[0_12px_32px_rgba(15,40,30,0.12)]">
                                <div className="mb-1.5 flex items-center gap-2.5 border-b border-[#eaeeec] px-2.5 pb-3 pt-2">
                                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#02875b] to-[#1ab277] text-[13px] font-semibold text-white">
                                        {initials}
                                    </span>
                                    <div className="min-w-0">
                                        <div className="truncate text-[13.5px] font-semibold text-[#1a2420]">
                                            {auth.user?.f_name ?? 'Master'} {auth.user?.l_name ?? 'Admin'}
                                        </div>
                                        <div className="truncate text-[11.5px] text-[#818c87]">{auth.user?.email}</div>
                                    </div>
                                </div>
                                <Link
                                    href="/admin/settings"
                                    onClick={() => setProfilePopOpen(false)}
                                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#1a2420] hover:bg-[#f0f3f1]"
                                >
                                    <UserCog className="h-4 w-4 text-[#818c87]" />
                                    <span>Profile settings</span>
                                </Link>
                                <Link
                                    href="/logout"
                                    method="post"
                                    as="button"
                                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium text-[#ec1d5d] hover:bg-[#feeef4]"
                                >
                                    <LogOut className="h-4 w-4" />
                                    <span>Log out</span>
                                </Link>
                            </div>
                        )}
                    </div>
                </div>

                {/* 250px White Section Panel */}
                {panelVisible && activeSection && (
                    <div
                        className={`h-full w-[250px] flex-none overflow-y-auto border-r border-[#eaeeec] bg-white ${
                            compactMode ? 'fixed left-[64px] top-[56px] z-30 h-[calc(100vh-56px)] shadow-[0_12px_32px_rgba(15,40,30,0.12)]' : ''
                        }`}
                    >
                        <div className="flex items-center justify-between px-[18px] pb-1.5 pt-[18px] lg:hidden">
                            <span className="text-xs font-bold uppercase tracking-wider text-[#818c87]">Menu</span>
                            <button type="button" onClick={() => setMobileOpen(false)} className="text-[#818c87]">
                                <X className="h-4 w-4" />
                            </button>
                        </div>

                        <div className="flex flex-col gap-1 px-[18px] pb-1.5 pt-[18px]">
                            <div className="flex min-w-0 items-center gap-2 text-[16px] font-bold tracking-[-0.015em] text-[#1a2420]">
                                <span className="truncate">{activeSection.label}</span>
                                {activeSection.showModuleBadge && (
                                    <span className="inline-flex flex-none items-center gap-1 rounded-full border border-[#9cd0d3] bg-[#e3f1f2] px-2 py-[2px] text-[10.5px] font-semibold text-[#006161]">
                                        <LayoutGrid className="h-[11px] w-[11px] text-[#107980]" />
                                        {moduleName}
                                    </span>
                                )}
                            </div>
                            <p className="text-[11.5px] leading-[1.4] text-[#818c87]">{activeSection.subtitle}</p>
                        </div>

                        <div className="px-3 pb-6 pt-2">
                            {/* Pinned Shortcuts Box */}
                            {pinnedItems.length > 0 && (
                                <div className="v2-pinned-card">
                                    <div className="flex items-center gap-1.5 px-2 pb-1.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#006161]">
                                        <Pin className="h-3 w-3 text-[#107980]" />
                                        <span>Pinned</span>
                                    </div>
                                    <div className="space-y-0.5">
                                        {pinnedItems.map((item) => (
                                            <Link
                                                key={`pin-${item.id}`}
                                                href={item.href}
                                                onClick={() => setMobileOpen(false)}
                                                className="flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] font-medium text-[#1a2420] hover:bg-white/60"
                                            >
                                                <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${DOT_COLOR_CLASS[item.dot]}`} />
                                                <span className="flex-1 truncate">{item.label}</span>
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Groups */}
                            {activeSection.groups.map((grp) => {
                                const isCollapsed = Boolean(collapsedGroups[grp.id]);
                                return (
                                    <div key={grp.id} className="mt-3.5 first:mt-1.5">
                                        {grp.label && (
                                            <button
                                                type="button"
                                                onClick={() => grp.collapsible && toggleGroup(grp.id)}
                                                className="flex w-full items-center gap-1.5 px-2.5 pb-1.5 pt-1 text-left text-[11px] font-semibold uppercase tracking-[0.08em] text-[#818c87] hover:text-[#4f5a54]"
                                            >
                                                <span>{grp.label}</span>
                                                {grp.collapsible && (
                                                    <ChevronDown
                                                        className={`ml-auto h-3.5 w-3.5 text-[#818c87] transition-transform duration-150 ${
                                                            isCollapsed ? '-rotate-90' : ''
                                                        }`}
                                                    />
                                                )}
                                            </button>
                                        )}

                                        {!isCollapsed && (
                                            <div className="flex flex-col gap-[1px]">
                                                {grp.items.map((item) => {
                                                    const active = isItemActive(item.href);
                                                    const pinned = pinnedIds.includes(item.id);
                                                    return (
                                                        <div key={item.id} className="group relative flex items-center">
                                                            <Link
                                                                href={item.href}
                                                                onClick={() => {
                                                                    setMobileOpen(false);
                                                                    if (compactMode) setPeekOpen(false);
                                                                }}
                                                                className={`relative flex w-full items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13px] transition-colors ${
                                                                    active
                                                                        ? 'bg-[#e3f1f2] font-semibold text-[#006161]'
                                                                        : 'font-medium text-[#1a2420] hover:bg-[#f0f3f1]'
                                                                }`}
                                                            >
                                                                {active && (
                                                                    <span className="absolute bottom-[7px] left-[-12px] top-[7px] w-[3px] rounded-r-[3px] bg-[#107980]" />
                                                                )}
                                                                <span className={`h-[7px] w-[7px] shrink-0 rounded-full ${DOT_COLOR_CLASS[item.dot]}`} />
                                                                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                                                                {typeof item.count === 'number' && (
                                                                    <span
                                                                        className={`rounded-full border px-1.5 text-[11px] font-medium tabular-nums ${
                                                                            active
                                                                                ? 'border-[#9cd0d3] bg-white text-[#107980]'
                                                                                : 'border-[#eaeeec] bg-[#f7faf8] text-[#818c87]'
                                                                        }`}
                                                                    >
                                                                        {item.count}
                                                                    </span>
                                                                )}
                                                            </Link>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.preventDefault();
                                                                    e.stopPropagation();
                                                                    togglePin(item.id);
                                                                }}
                                                                title={pinned ? 'Unpin' : 'Pin'}
                                                                className={`absolute right-1.5 grid h-6 w-6 place-items-center rounded-md transition ${
                                                                    pinned
                                                                        ? 'bg-[#e3f1f2] text-[#107980] opacity-100'
                                                                        : 'text-[#818c87] opacity-0 hover:bg-[#f0f3f1] hover:text-[#1a2420] group-hover:opacity-100'
                                                                }`}
                                                            >
                                                                {pinned ? <PinOff className="h-3 w-3" /> : <Pin className="h-3 w-3" />}
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </aside>

            {/* ================= MAIN CONTENT ================= */}
            <main id="main-content" className={`min-h-screen pt-[56px] transition-[padding] duration-200 ${contentLeftOffset}`}>
                <div className="mx-auto max-w-[1600px] space-y-4 px-4 py-5 sm:px-6">
                    {(title || actions) && (
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h1 className="flex items-center gap-3.5 text-[20px] font-semibold leading-6 text-[#334257]">
                                    {pageIcon && (
                                        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#107980]/10 text-[#107980]">
                                            {pageIcon}
                                        </span>
                                    )}
                                    <span>{title}</span>
                                </h1>
                                {subtitle && <p className="mt-1 text-xs text-[#7a879b]">{subtitle}</p>}
                            </div>
                            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                        </div>
                    )}
                    {children}
                </div>
            </main>
        </div>
    );
}

export function AdminShell(props: {
    children: ReactNode;
    title?: string;
    subtitle?: string;
    actions?: ReactNode;
    pageIcon?: ReactNode;
    forceCollapseSidebar?: boolean;
}) {
    return (
        <ToastProvider>
            <AdminShellInner {...props} />
        </ToastProvider>
    );
}
