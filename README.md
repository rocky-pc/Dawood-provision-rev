# Dawood Provision — Independent Admin Panel

Production-ready, vendor-independent Admin Panel for **Dawood Provision Pte Ltd** (137 Potong Pasir Avenue 3, #01-146, Singapore 350137).

## Architecture Stack
- **Backend:** PHP 8.2+ / Laravel 12, Service-Repository domain layer, Eloquent ORM, DomPDF, FastExcel, HTMLPurifier, Gregwar Captcha.
- **Frontend:** Inertia.js v3, React 19, TypeScript (strict), Vite 6, Tailwind CSS v4, Lucide Icons.
- **Database:** MySQL 8 (`utf8mb4` + `SPATIAL` zone polygons) with portable SQLite support for isolated automated testing.
- **Independence & Security:** Zero proprietary product activation, zero purchase-code gates, zero external vendor telemetry, opaque `remember_token` session integrity (no reversible `p_token` cookies), 100% `auth:admin` + `module:*` RBAC enforcement, and `ZoneScope` multi-tenant isolation.

## Local Setup & Installation
```bash
# 1. Install PHP & Node dependencies
composer install
npm install

# 2. Configure environment
cp .env.example .env
php artisan key:generate
# Set DB_CONNECTION=mysql (or sqlite for local dev) and DB_* credentials in .env

# 3. Migrate & seed Singapore baseline (Zone 2 Potong Pasir 350137, Grocery Store, Super Admin)
php artisan migrate --seed

# 4. Build frontend assets
npm run build
```

## Default Seeded Accounts (Development / Testing Only)
Change credentials immediately before any production deployment:
- **Super Admin (`/login/admin`):** `admin@dawoodprovision.com` / `Admin@12345`
- **Zone-2 Admin Employee (`/login/admin-employee`):** `employee@dawoodprovision.com` / `Employee@12345`

## Verification & Testing
```bash
npm run typecheck
npm run build
php artisan test
```
