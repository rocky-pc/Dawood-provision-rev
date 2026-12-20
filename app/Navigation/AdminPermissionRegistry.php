<?php

namespace App\Navigation;

class AdminPermissionRegistry
{
    public const GROUPS = [
        'General' => [
            'dashboard' => 'Dashboard & Statistics',
            'profile' => 'Admin Profile & Password',
        ],
        'Users' => [
            'user_overview' => 'Users Overview Dashboard',
            'customer_management' => 'Customers, Subscribers, Contacts & Chat',
            'customer_wallet' => 'Customer Wallet & Bonuses',
            'customer_loyalty_point' => 'Customer Loyalty Points',
            'cashback' => 'CashBack Offers',
            'deliveryman' => 'Deliverymen & Reviews',
            'employee' => 'Admin Roles & Staff',
        ],
        'Finance' => [
            'withdraw_list' => 'Store & DM Withdraw Requests',
            'disbursement' => 'Auto Disbursement Batches',
            'collect_cash' => 'Collect Cash Transactions',
            'provide_dm_earning' => 'Pay Deliveryman Earnings',
            'withdraw_method' => 'Withdrawal Methods',
            'admin_text_module' => 'Admin Tax Reports',
            'vendor_vat_report' => 'Vendor VAT Reports',
        ],
        'Dispatch' => [
            'dispatch' => 'Live Dispatch Overview',
        ],
        'Reports' => [
            'report' => 'Transaction & Stock Reports',
            'earning_report' => 'Admin, Store & DM Earning Reports',
            'disbursement_report' => 'Disbursement Report',
            'expense_report' => 'Expense Reports',
            'sales_report' => 'Order & Parcel Sales Reports',
            'performance_report' => 'Store & Item Performance Reports',
        ],
        'Settings' => [
            'settings' => 'Business Setup, Zones & Delivery Rules',
            'module' => 'Business Modules Setup',
            'subscription' => 'Vendor Subscriptions',
            'pro_customer_subscription' => 'ProCustomer Subscriptions & Plans',
            'system_tax' => 'System Tax & VAT Setup',
            'social_media' => 'Social Media Links',
            'landing_pages' => 'Landing Page CMS',
            'business_pages' => 'Legal & Business Pages',
            'seo' => 'Page SEO Metadata',
            'system_config' => 'App, WebSocket & Language Settings',
            'login_setup' => 'Login URL & Auth Settings',
            'email_setups' => 'Email Templates & Status',
            'notification_setup' => 'FCM & Notification Gates',
            'third_party-ms' => 'Third-Party, Maps, SMS, Payment, AI & ERP',
            'gallery' => 'File Manager & Media Gallery',
            'clean_database' => 'Clean Database Utility',
            'database_backup' => 'Database Backup & Restore',
        ],
        'Modules' => [
            'order' => 'Orders & Refunds',
            'pos' => 'POS Terminal',
            'parcel' => 'Parcel Categories & Orders',
            'prescription_request' => 'Prescription Requests',
            'campaign' => 'Campaigns & Flash Sales',
            'banner' => 'Banners & Smart Banners',
            'coupon' => 'Coupons, BOGO, Bundles, Happy Hour & Ads',
            'notification' => 'Push Notifications',
            'reels' => 'Shoppable Reels',
            'category' => 'Categories, Attributes, Units, Brands & Pharmacy Meta',
            'addon' => 'Food Addons & Categories',
            'item' => 'Products, Approvals, Stock & AI Auto-Fill',
            'store' => 'Vendors & Stores',
            'store_bulk' => 'Store Bulk Import & Export',
        ],
    ];

    public static function allKeys(): array
    {
        $keys = [];
        foreach (self::GROUPS as $group) {
            foreach (array_keys($group) as $key) {
                $keys[] = $key;
            }
        }
        return $keys;
    }

    public static function isValid(string $key): bool
    {
        return in_array($key, self::allKeys(), true);
    }
}
