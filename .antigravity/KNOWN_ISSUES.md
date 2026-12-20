# KNOWN_ISSUES.md

1. **MySQL 8 Root Credentials on Local Host:** `mysql.exe -u root` without password returns `ERROR 1045`. Independent project uses isolated SQLite (`database/database.sqlite`) for immediate automated verification and local testing, while `.env.example` and all migrations/models are written cleanly for MySQL 8 (`utf8mb4` + conditional `SPATIAL` index on `zones.coordinates`).
2. **Legacy 6amMart Defects Intentionally Not Replicated:**
   - Reversible `p_token` encrypted password cookie replaced by standard Laravel `remember_token`.
   - 4 unauthenticated `admin/zone/*` routes and 33 unpermissioned admin routes hardened under `auth:admin` + `module:*`.
   - Broken routes (`admin.item.search`, `admin.store.search`, `subscriptionackage.destroy`, `set-payment-method`) and empty resource stubs excluded/fixed.
   - Standalone DM App Setup, DM Loyalty, and DM Referral settings kept disabled (`0`) and omitted from UI per `PANEL_CHANGES_AND_DISABLED_FEATURES.txt`.
