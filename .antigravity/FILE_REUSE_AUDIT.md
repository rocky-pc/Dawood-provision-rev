# FILE_REUSE_AUDIT.md — Source Provenance & Licensing Classification

**Reference Codebase:** `c:\xampp\htdocs\Adminv4.3` (Read-Only)
**Audit Policy:** Absence of license headers inside an individual file does NOT grant permission to copy proprietary 6amMart/6amTech source code. All proprietary application code is cleanly reimplemented from documented functional specifications (`ADMIN_PANEL_BLUEPRINT/`).

## Classification Summary

### Category A — Authorized Reusable Components (Open-Source / First-Party Specs)
1. **Open-Source Packagist & NPM Dependencies (freshly installed, not copied from `vendor/`):**
   - Laravel 12 (`laravel/framework`, MIT), Inertia.js (`inertiajs/inertia-laravel`, `@inertiajs/react`, MIT), React 19 (MIT), Vite (MIT), Tailwind CSS (MIT), TypeScript (Apache-2.0), Ziggy (MIT), Lucide Icons (ISC), TanStack Table (MIT), Zod (MIT), PHPUnit (BSD-3), `gregwar/captcha` (MIT), `ezyang/htmlpurifier` (LGPL-2.1+), `matanyadaev/laravel-eloquent-spatial` (MIT), `maatwebsite/excel` (MIT), `barryvdh/laravel-dompdf` (MIT), `laravel/passport` (MIT), `laravel/reverb` (MIT).
2. **First-Party Dawood Provision Data & Specifications:**
   - Singapore Potong Pasir 350137 Zone 2 geographic/postal dataset (`18` areas, `19` postal sectors, Levels 1–2 `0–10 km`).
   - Panel-managed Deliveryman workflow rules (`PANEL_CHANGES_AND_DISABLED_FEATURES.txt` specification).
   - Swarm configuration conventions adapted from `.agents/`.

### Category B — Refactorable Architectural Contracts (Clean-Room Adapted)
1. **Configuration & Capability Schemas:**
   - `config/module.php` capability matrix (`grocery`, `food`, `pharmacy`, `ecommerce`, `parcel` flags).
   - `AdminPermissionRegistry` (refactored and reconciled from legacy `AdminRolePermissionForm` + `Helpers::admin_workspace_modules()` to close `zone` / `employee_role` mismatches).
   - External API v1 & ERP integration JSON envelope contracts (`EnforceApiEnvelope`, `erp.api` SHA-256 auth).
   - Hardened `config/session.php` (`same_site => 'lax'`), `config/cors.php` (env origin allowlist), and `.env.example` (stripped of `SOFTWARE_ID`, `PURCHASE_CODE`, `BUYER_USERNAME`, `REACT_APP_KEY`).

### Category C — Independent Clean-Room Reimplementation Required (No Proprietary Copy)
1. **All Legacy Controllers, Services, Traits, Repositories, Helpers & Middleware:**
   - Independently written in clean PHP 8.3+/Laravel 12 following `ADMIN_PANEL_BLUEPRINT/10_BUSINESS_LOGIC_AND_WORKFLOWS.md`, `11_ADMIN_PANEL_ARCHITECTURE.md`, and `13_MODULE_WISE_RECREATION_SPECIFICATION.md`.
2. **All Legacy Blade Views (`resources/views/admin-views/`), jQuery Scripts & Front Theme CSS (`public/assets/admin/`):**
   - Replaced 100% by clean-room React 19 + TypeScript + Tailwind CSS + Inertia.js pages and reusable components (`DataTable`, `FilterDrawer`, `StatusToggle`, `MultiLangTabs`, `ZonePolygonMap`, etc.).
3. **Excluded Proprietary Licensing & Dead Files (Never Implemented):**
   - `ActivationCheckMiddleware`, `ActivationTrait`, `AddonActivationController`, `AddonActivationService`, `config/system-addons.php`, `routes/install.php`, `routes/update.php`, `InstallController`, `UpdateController`, `installation/`, `p_token` password cookie, `MailConfig` dead model, `/test` closures, and `6amMart`/`6amTech` branding.
