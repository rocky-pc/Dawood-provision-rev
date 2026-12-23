# ROUTE_MATRIX.md — Admin Panel Route & RBAC Coverage Matrix

**Verified Coverage (Gate 3):** `574` total routes (`538` `/admin/*` + `9` `/taxvat/*` = `547` Admin routes, `100%` guarded by `admin` + `module:*`; `0` unresolvable controller methods; `135` `Inertia::render()` calls with `0` missing TSX pages).

| Domain | Route Prefix | Permission Key (`module:*`) | Status |
|---|---|---|---|
| Auth & Captcha | `/login/{tab}`, `/login_submit`, `/logout`, `/reload-captcha`, `/password-reset`, `/verify-otp` | `guest` / public auth | COMPLETED |
| Profile & Notifications | `/admin/settings`, `/admin/settings-password`, `/admin/get-store-data` | `module:profile` / `module:dashboard` | COMPLETED |
| Dashboards & Search | `/admin`, `/admin/users`, `/admin/dispatch`, `/admin/transactions`, `/admin/search-routing` | `module:dashboard`, `module:user_overview`, `module:dispatch` | COMPLETED |
| Employees & Roles | `/admin/users/custom-role/*`, `/admin/users/employee/*` | `module:employee` | COMPLETED |
| Zones & Delivery | `/admin/business-settings/zone/*`, `/admin/delivery-management/*`, `/admin/users/delivery-man/*` | `module:settings`, `module:deliveryman` | COMPLETED |
| Vendors & Stores | `/admin/users/vendor/*`, `/admin/store/*` | `module:store`, `module:store_bulk` | COMPLETED |
| Subscriptions | `/admin/business-settings/subscription/*` | `module:subscription` | COMPLETED |
| Customers & ProCustomer | `/admin/users/customer/*`, `/admin/pro-customer/*`, `/admin/users/contact/*`, `/admin/message/*` | `module:customer_management`, `customer_wallet`, `customer_loyalty_point`, `pro_customer_subscription` | COMPLETED |
| Catalog & Modules | `/admin/business-settings/module/*`, `/admin/category/*`, `/admin/store-category/*`, `/admin/attribute/*`, `/admin/unit/*`, `/admin/brand/*`, `/admin/addon*` | `module:module`, `module:category`, `module:addon` | COMPLETED |
| Items, Pharmacy & AI | `/admin/item/*`, `/admin/pharmacy-item/*`, `/admin/common-condition/*`, `/admin/medicine-form/*`, `/admin/product/*` | `module:item`, `module:category` | COMPLETED |
| Orders, POS & Refunds | `/admin/order/*`, `/admin/pos/*`, `/admin/refund/*` | `module:order`, `module:pos` | COMPLETED |
| Parcel & Prescriptions | `/admin/parcel/*`, `/admin/prescription-request/*` | `module:parcel`, `module:prescription_request` | COMPLETED |
| Finance & Tax | `/admin/transactions/*`, `/taxvat/*` | `module:withdraw_list`, `disbursement`, `collect_cash`, `provide_dm_earning`, `withdraw_method`, `system_tax` | COMPLETED |
| Promotions & Reels | `/admin/coupon/*`, `/admin/campaign/*`, `/admin/flash-sale/*`, `/admin/bogo-offer/*`, `/admin/happy-hour/*`, `/admin/bundle/*`, `/admin/cashback/*`, `/admin/advertisement/*`, `/admin/banner/*`, `/admin/promotional-banner/*`, `/admin/notification/*`, `/admin/reels/*` | `module:coupon`, `campaign`, `banner`, `notification`, `reels`, `cashback` | COMPLETED |
| CMS & Settings | `/admin/business-settings/*`, `/admin/landing-page` | `module:settings`, `business_pages`, `landing_pages`, `seo`, `system_config`, `login_setup`, `email_setups`, `notification_setup`, `third_party-ms`, `gallery`, `clean_database`, `database_backup` | COMPLETED |
| Reports | `/admin/transactions/report/*` | `module:report`, `earning_report`, `sales_report`, `performance_report`, `disbursement_report`, `expense_report`, `admin_text_module`, `vendor_vat_report` | COMPLETED |
| ERP Integration API | `/api/v1/erp/*` (10 endpoints) | `erp.api` (Bearer `api_key` + SHA-256 `X-API-Secret`) | COMPLETED |
