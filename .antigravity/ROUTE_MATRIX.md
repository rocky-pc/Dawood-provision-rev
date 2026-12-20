# ROUTE_MATRIX.md — Admin Panel Route & RBAC Coverage Matrix

**Target:** 100% of active Admin routes authenticated (`auth:admin`, `AdminMiddleware`), module-scoped (`CurrentModule`), and RBAC-protected (`module:<key>`).
**Legacy Gaps Closed:** 4 unauthenticated `admin/zone/*` routes, `apple-login/update`, 33 unpermissioned admin routes, 4 broken routes (`admin.item.search`, `admin.store.search`, `subscriptionackage.destroy`, `set-payment-method`), `/test` closures, and `actch` licensing middleware removed.

| Domain | Route Prefix | Permission Key (`module:*`) | Status |
|---|---|---|---|
| Auth & Captcha | `/login/{tab}`, `/login_submit`, `/logout`, `/reload-captcha`, `/password-reset`, `/verify-otp` | `guest` / public auth | PENDING |
| Profile & Notifications | `/admin/settings`, `/admin/settings-password`, `/admin/get-store-data` | `module:profile` / `module:dashboard` | PENDING |
| Dashboards & Search | `/admin`, `/admin/users`, `/admin/dispatch`, `/admin/transactions`, `/admin/search-routing` | `module:dashboard`, `module:user_overview`, `module:dispatch` | PENDING |
| Employees & Roles | `/admin/users/custom-role/*`, `/admin/users/employee/*` | `module:employee` | PENDING |
| Vendors & Stores | `/admin/users/vendor/*`, `/admin/store/*` | `module:store`, `module:store_bulk` | PENDING |
| Subscriptions | `/admin/business-settings/subscription/*` | `module:subscription` | PENDING |
| Customers & ProCustomer | `/admin/users/customer/*`, `/admin/pro-customer/*`, `/admin/users/contact/*`, `/admin/message/*` | `module:customer_management`, `customer_wallet`, `customer_loyalty_point`, `pro_customer_subscription` | PENDING |
| Catalog & Modules | `/admin/business-settings/module/*`, `/admin/category/*`, `/admin/store-category/*`, `/admin/attribute/*`, `/admin/unit/*`, `/admin/brand/*`, `/admin/addon*` | `module:module`, `module:category`, `module:addon` | PENDING |
| Items, Pharmacy & AI | `/admin/item/*`, `/admin/pharmacy-item/*`, `/admin/common-condition/*`, `/admin/medicine-form/*`, `/admin/product/*` | `module:item`, `module:category` | PENDING |
| Orders, POS & Refunds | `/admin/order/*`, `/admin/pos/*`, `/admin/refund/*` | `module:order`, `module:pos` | PENDING |
| Parcel & Prescriptions | `/admin/parcel/*`, `/admin/prescription-request/*` | `module:parcel`, `module:prescription_request` | PENDING |
| Finance & Tax | `/admin/transactions/*`, `/taxvat/*` | `module:withdraw_list`, `disbursement`, `collect_cash`, `provide_dm_earning`, `withdraw_method`, `system_tax` | PENDING |
| Zones & Delivery | `/admin/business-settings/zone/*`, `/admin/delivery-management/*`, `/admin/users/delivery-man/*` | `module:settings`, `module:deliveryman` | PENDING |
| Promotions & Reels | `/admin/coupon/*`, `/admin/campaign/*`, `/admin/flash-sale/*`, `/admin/bogo-offer/*`, `/admin/happy-hour/*`, `/admin/bundle/*`, `/admin/cashback/*`, `/admin/advertisement/*`, `/admin/banner/*`, `/admin/promotional-banner/*`, `/admin/notification/*`, `/admin/reels/*` | `module:coupon`, `campaign`, `banner`, `notification`, `reels`, `cashback` | PENDING |
| CMS & Settings | `/admin/business-settings/*`, `/admin/landing-page` | `module:settings`, `business_pages`, `landing_pages`, `seo`, `system_config`, `login_setup`, `email_setups`, `notification_setup`, `third_party-ms`, `gallery`, `clean_database`, `database_backup` | PENDING |
| Reports | `/admin/transactions/report/*`, `/admin/report/*` | `module:report`, `earning_report`, `sales_report`, `performance_report`, `disbursement_report`, `expense_report`, `admin_text_module`, `vendor_vat_report` | PENDING |
