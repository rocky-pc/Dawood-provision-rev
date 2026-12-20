# MASTER_PLAN.md — Dawood Provision Independent Admin Panel

**Target Directory:** `c:\xampp\htdocs\dawood-admin-independent`
**Read-Only Reference:** `c:\xampp\htdocs\Adminv4.3` (strictly untouched)
**Blueprint Source:** `c:\xampp\htdocs\Adminv4.3\ADMIN_PANEL_BLUEPRINT\`
**Target Git Remote:** `https://github.com/rocky-pc/Dawood-provision-rev.git`

## Architecture Decision
- **Backend:** Clean Laravel 12 (PHP 8.5 / 8.2+) modular domain architecture (Controllers, FormRequests, Domain Services, Repositories, Eloquent Models, Scopes, Traits, Events, Jobs).
- **Frontend:** Inertia.js + React 19 + TypeScript + Vite + Tailwind CSS (clean-room V2 Workspace Shell replacing legacy 6amMart Blade/jQuery/Front-theme views).
- **Database:** Consolidated, ordered Laravel migrations covering the 215 documented tables across 18 domains (MySQL 8 `SPATIAL` compatible + SQLite test/dev fallback), plus deterministic Singapore Zone 2 (`Potong Pasir 350137`) and `Grocery Store` (`id=1`) seeders.
- **Compliance & Independence:** Zero `6amMart`/`6amTech` branding, zero `ActivationCheckMiddleware`/`ActivationTrait`/`AddonActivationController`, zero `/install` or `/update` wizards, zero `p_token` encrypted password cookies.

## Implementation Phases
- **Phase 0:** Workspace Bootstrap, Composer & NPM dependencies, Tailwind/Inertia/TS setup, `.antigravity/` tracking, Git init.
- **Phase 1:** Consolidated Database Schema (18 domains), Eloquent Models & Relationships, Singapore Zone 2 + SuperAdmin + RBAC + Settings Seeders.
- **Phase 2:** Auth (`admin` guard, `AdminMiddleware`, `RecaptchaService`, `StrongPassword`, OTP reset), `AdminPermissionRegistry` (45+ keys), `ZoneScope`, and `AdminShell` React V2 Workspace Layout + `Ctrl+K` Global Search.
- **Phase 3:** Dashboards (`Module`, `Users`, `Dispatch`, `Transactions`) + Global Search Routing + Polling.
- **Phase 4:** Singapore Zones, Z3 Readiness Gate, Areas, Zip Codes, 9-Step `DeliveryChargeService`, ETA, Surge, Free Delivery, Additional Charges, Vehicles, and Panel-Managed Deliverymen (with DM-app features disabled/hidden).
- **Phase 5:** Vendors, Stores (10-tab 360 view, `paused_by_vendor`, `VendorCashLimitService`), Subscriptions, Customers, Wallet, Loyalty, ProCustomer, Contacts, Live Chat & Automated Messages.
- **Phase 6:** Catalog (`Modules`, `Categories`, `StoreCategories`, `Attributes`, `Units`, `Brands`, `Addons`), Items (variation matrices, `TempProduct` diff approval, bulk import/export), Pharmacy (`MasterItems`, `Approvals`, `StoreItems`, `Stock`, `CommonConditions`, `MedicineForms`), and `AI` Product Auto-Fill.
- **Phase 7:** Orders (11 status tabs, transitions, live `OrderEditLog`, offline payments, repeat lock, refunds, A4/80mm invoices), POS Terminal, Parcel, Prescriptions.
- **Phase 8:** Finance (`OrderTransaction` ledger, Store/DM Withdrawals, Disbursement Batches with balance invariant, Collect Cash, Pay DM Earnings, Withdrawal Methods) & `TaxModule` (rates & inclusive/exclusive setup).
- **Phase 9:** Marketing & Promotions (Coupons, Basic/Item Campaigns, Flash Sales, BOGO, Happy Hour, Bundles, CashBack, Advertisements, Banners, Smart Banners, Notifications, `ReelsModule`), CMS & Legal Pages, 15 Reports + Exports, System Settings, ERP Integration & Diagnostics.
- **Phase 10:** Full QA Verification (PHPUnit, route/RBAC coverage audit, zero-licensing grep audit, `npm run build`, `tsc --noEmit`, browser smoke test) & Git push.
