# DECISION_LOG.md

| ID | Date | Decision | Rationale |
|---|---|---|---|
| D-01 | 2026-12-20 | Clean-room Laravel 12 + Inertia + React 19 + TypeScript + Tailwind CSS architecture | Recommended in `11_ADMIN_PANEL_ARCHITECTURE.md` & `14_INDEPENDENT_IMPLEMENTATION_ROADMAP.md`; eliminates 100% of proprietary 6amMart Blade/jQuery/Front-theme licensing risk while preserving 100% domain logic parity. |
| D-02 | 2026-12-20 | Strictly clean-room PHP backend (Category C) | Per User Request Section 5 ("absence of licensing-related code does not establish permission to copy"), all proprietary controllers, services, helpers, and views are independently implemented from the `ADMIN_PANEL_BLUEPRINT/` specifications. |
| D-03 | 2026-12-20 | Portable Migrations (MySQL 8 + SQLite test driver support) | Ensures `php artisan migrate --seed` and `php artisan test` run deterministically in CI/local SQLite while supporting MySQL 8 `SPATIAL` indexes in production. |
| D-04 | 2026-12-20 | Reconcile `AdminPermissionRegistry` as single RBAC source of truth | Fixes legacy `zone` and `employee_role` key mismatches and enforces `module:*` on 100% of Admin routes. |
| D-05 | 2026-12-20 | Preserve Singapore Zone 2 (`Potong Pasir 350137`) & Panel-Managed DM constraints | Matches `PROJECT_STATUS.md` and `PANEL_CHANGES_AND_DISABLED_FEATURES.txt`. |
