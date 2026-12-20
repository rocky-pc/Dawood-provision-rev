# DEPENDENCY_AUDIT.md — Package & Licensing Compliance

| Package / Tool | Layer | License | Purpose | Compliance Status |
|---|---|---|---|---|
| `laravel/framework` (^12.0) | Backend | MIT | Core PHP web framework | Compliant |
| `inertiajs/inertia-laravel` | Backend | MIT | Server-side Inertia adapter | Compliant |
| `tightenco/ziggy` | Backend/JS | MIT | Typed/named route generation | Compliant |
| `laravel/sanctum` / `laravel/passport` | Backend | MIT | API token / OAuth2 compatibility | Compliant |
| `matanyadaev/laravel-eloquent-spatial` | Backend | MIT | Spatial Polygon support for zones | Compliant |
| `gregwar/captcha` | Backend | MIT | Built-in image CAPTCHA fallback | Compliant |
| `ezyang/htmlpurifier` | Backend | LGPL-2.1+ | Rich-text XSS sanitization | Compliant |
| `intervention/image` | Backend | MIT | Image resize & WebP conversion | Compliant |
| `maatwebsite/excel` / `phpoffice/phpspreadsheet` | Backend | MIT / MIT | Streaming Excel/CSV import & export | Compliant |
| `barryvdh/laravel-dompdf` | Backend | MIT | A4 & thermal PDF invoice rendering | Compliant |
| `react` & `react-dom` (^19) | Frontend | MIT | UI component runtime | Compliant |
| `@inertiajs/react` | Frontend | MIT | SPA bridge without API boilerplate | Compliant |
| `typescript` | Frontend | Apache-2.0 | Strict static typing | Compliant |
| `tailwindcss` + `@tailwindcss/vite` | Frontend | MIT | Utility-first V2 design system | Compliant |
| `lucide-react` | Frontend | ISC | Clean SVG icon set (replaces proprietary icon fonts) | Compliant |
| `vitest` / `@playwright/test` | Testing | MIT / Apache-2.0 | Frontend unit & E2E verification | Compliant |

## Proprietary Dependency Exclusions
- **Removed:** Envato/6amTech purchase code verification (`check.6amtech.com`, `activation.6amtech.com`), `config/system-addons.php`, `SOFTWARE_ID`, `PURCHASE_CODE`, `BUYER_USERNAME`.
- **Removed:** Legacy `laravel-mix` / `webpack.mix.js`, Bootstrap 4 commercial Front theme assets, jQuery DOM-patching scripts.
- **Note:** Payment gateway SDKs (Stripe, etc.) and OpenAI/FCM clients use official open-source SDKs or standard Laravel HTTP (`guzzlehttp/guzzle`) with user-provided credentials in `.env` / DB `addon_settings`.
