# PROGRESS.md

**Last Updated:** 2026-12-22
**Current Phase:** Phase 7 — Orders, POS Terminal, Parcel & Prescriptions

## Completed Milestones
- [x] Phase 0–3: Bootstrap, 215-table consolidated schema + 188 models + 8 seeders, Auth/RBAC (`AdminPermissionRegistry`, `ZoneScope`), V2 `AdminShell`, Dashboards & `Ctrl+K` Global Search.
- [x] Phase 4: Singapore Zones (Z3 Gate), Areas, ZipCodes, 9-Step `DeliveryChargeService`, `SurgePriceService`, `EtaService`, Vehicles, Panel-Managed Deliverymen.
- [x] Phase 5: Vendors, Stores (10-tab 360°, `paused_by_vendor`, `VendorCashLimitService`), Subscriptions + DomPDF invoice, Customers, Wallet + Bonuses, Loyalty, ProCustomer, Contacts, Live Chat & Automated Messages.
- [x] Phase 6: Catalog (`Modules`, `Categories`, `StoreCategories`, `Attributes`, `Units`, `Brands`, `Addons`), Items (Cartesian/food variations, `TempProduct` diff approval, bulk import/export), Pharmacy (`MasterItems`, `Approvals` with `soldOutsideZone`, `StoreItems`, `Stock`, `CommonConditions`, `MedicineForms`), and `Modules/AI` 9 auto-fill endpoints — 27/27 tests (941 assertions) passing.

## In Progress
- [ ] Phase 7 (`T-13`): Orders (11 tabs, status engine, live `OrderEditLog`, offline payments, repeat lock, refunds, A4/80mm invoices), POS Terminal, Parcel & Prescriptions.
