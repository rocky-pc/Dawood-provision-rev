# PROGRESS.md

**Last Updated:** 2026-12-20
**Current Phase:** Phase 4 — Singapore Zones, Delivery Pricing Engine & Panel-Managed Fleet

## Completed Milestones
- [x] Phase 0: Workspace bootstrap (`Laravel 12.77`, `Inertia v3`, `React 19`, `TypeScript 5.8`, `Tailwind v4`, `Vite 6`), Git initialized and pushed to `origin/main`.
- [x] Phase 1: Consolidated 19 migrations (207+ domain tables + framework tables), 188 clean-room Eloquent models, and 8 deterministic seeders (Singapore Zone 2 Potong Pasir 350137, Grocery Store `id=1`, Super Admin & Employee, 9 DM-app specs forced `0`, synthetic demo catalog/orders).
- [x] Phase 2: Independent Auth (`AdminLoginController`, `PasswordResetController`, `CaptchaController`, `RecaptchaService`, `StrongPassword`), RBAC (`AdminPermissionRegistry`, `AdminMiddleware`, `ModulePermissionMiddleware`, `ZoneScope`, `CustomRoleController`, `EmployeeController`), zero `p_token` cookie, V2 `AdminShell` & shared UI primitives.
- [x] Phase 3: Dashboards (`ModuleDashboard`, `UsersDashboard`, `DispatchDashboard`, `TransactionsDashboard`) + `Ctrl+K` `SearchRoutingController` — 8 PHPUnit tests (69 assertions) passing, `tsc --noEmit` & `vite build` passing.

## In Progress
- [ ] Phase 4: Singapore Zones (Z3 Readiness), Areas, ZipCodes, 9-Step `DeliveryChargeService`, ETA, Surge, Free Delivery, Additional Charges, Vehicles, and Panel-Managed Deliverymen.
