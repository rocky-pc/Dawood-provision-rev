# NEXT_ACTIONS.md

All planned implementation, verification, and documentation tasks (`T-00` through `T-17`) are **COMPLETED**.

## Optional Production Deployment Steps (Operator Action)
1. Configure production MySQL 8 database credentials, mail/SMS/FCM/Maps/OpenAI keys in `.env` (never commit `.env`).
2. Run `php artisan migrate --seed --force` on the target MySQL 8 database.
3. Change default seeded Admin/Employee passwords immediately via `/admin/settings`.
4. Run `npm run build` and `php artisan optimize`.
