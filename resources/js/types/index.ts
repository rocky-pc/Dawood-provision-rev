export interface AdminUser {
    id: number;
    f_name: string | null;
    l_name: string | null;
    email: string;
    phone: string | null;
    image: string | null;
    role_id: number;
    role_name: string;
    zone_id: number | null;
    is_super_admin: boolean;
}

export interface ModuleCapabilities {
    item_catalog: boolean;
    add_on: boolean;
    stock: boolean;
    veg_non_veg: boolean;
    unit: boolean;
    order_attachment: boolean;
    item_available_time: boolean;
    is_parcel: boolean;
    organic: boolean;
    cutlery: boolean;
    common_condition: boolean;
    nutrition: boolean;
    allergy: boolean;
    basic: boolean;
    halal: boolean;
    brand: boolean;
    generic_name: boolean;
    promotions: boolean;
    other_banners: boolean;
    eta: boolean;
    surge: boolean;
    delivery_charge_setup: boolean;
    delivery_rule: boolean;
    product_gallery: boolean;
}

export interface ActiveModule {
    id: number;
    module_name: string;
    module_type: 'grocery' | 'food' | 'pharmacy' | 'ecommerce' | 'parcel' | string;
    capabilities: ModuleCapabilities;
}

export interface ModuleSummary {
    id: number;
    module_name: string;
    module_type: string;
    icon?: string | null;
    thumbnail?: string | null;
}

export interface LanguageOption {
    code: string;
    label: string;
    direction?: 'ltr' | 'rtl';
}

export interface SidebarCounts {
    all: number;
    scheduled: number;
    pending: number;
    accepted: number;
    processing: number;
    item_on_the_way: number;
    delivered: number;
    canceled: number;
    failed: number;
    refunded: number;
    offline_payments: number;
    refund_requests: number;
    pending_items: number;
    pending_stores: number;
    pending_dm: number;
    unread_messages: number;
}

export interface SharedPageProps {
    appName: string;
    auth: {
        user: AdminUser | null;
        permissions: string[];
    };
    activeModule: ActiveModule | null;
    modules: ModuleSummary[];
    languages: LanguageOption[];
    siteDirection: 'ltr' | 'rtl';
    sidebarCounts?: SidebarCounts;
    flash: {
        success?: string | null;
        error?: string | null;
        warning?: string | null;
    };
    [key: string]: unknown;
}

export interface Paginated<T> {
    data: T[];
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
}
