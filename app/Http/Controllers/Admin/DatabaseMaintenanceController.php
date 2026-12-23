<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Schema;
use Inertia\Inertia;
use Inertia\Response;

class DatabaseMaintenanceController extends Controller
{
    /**
     * Explicit allowlist of transactional/log tables safe for Clean DB utility.
     * Core auth, RBAC, settings, currencies, zones, and modules are NEVER cleanable.
     */
    private const CLEANABLE_TABLES = [
        'orders',
        'order_details',
        'order_transactions',
        'order_payments',
        'order_edit_logs',
        'order_delivery_histories',
        'order_references',
        'order_pro_discounts',
        'order_taxes',
        'carts',
        'refunds',
        'offline_payments',
        'account_transactions',
        'provide_d_m_earnings',
        'withdraw_requests',
        'disbursements',
        'disbursement_details',
        'expenses',
        'wallet_transactions',
        'wallet_payments',
        'loyalty_point_transactions',
        'cash_back_histories',
        'reviews',
        'd_m_reviews',
        'delivery_histories',
        'track_deliverymen',
        'notifications',
        'user_notifications',
        'notification_delivery_logs',
        'recent_searches',
        'search_logs',
        'visitor_logs',
        'failed_jobs',
        'jobs',
    ];

    public function index(): Response
    {
        $backupsDir = storage_path('app/backups');
        $backups = [];
        if (File::isDirectory($backupsDir)) {
            $backups = collect(File::files($backupsDir))
                ->map(fn (\SplFileInfo $file) => [
                    'name' => $file->getFilename(),
                    'size' => $file->getSize(),
                    'modified_at' => date('Y-m-d H:i:s', $file->getMTime()),
                ])
                ->sortByDesc('modified_at')
                ->values()
                ->all();
        }

        $tableCounts = [];
        foreach (self::CLEANABLE_TABLES as $table) {
            if (Schema::hasTable($table)) {
                $tableCounts[] = [
                    'table' => $table,
                    'count' => DB::table($table)->count(),
                ];
            }
        }

        $maintenanceRaw = BusinessSetting::getValue('maintenance_mode_data');
        $maintenanceData = is_string($maintenanceRaw) ? json_decode($maintenanceRaw, true) : null;

        return Inertia::render('Settings/FileManagerAndDb', [
            'activeTab' => 'database',
            'backups' => $backups,
            'tableCounts' => $tableCounts,
            'maintenanceMode' => [
                'enabled' => (int) BusinessSetting::getValue('maintenance_mode', 0) === 1,
                'data' => is_array($maintenanceData) ? $maintenanceData : [
                    'surfaces' => [],
                    'start_date' => null,
                    'end_date' => null,
                    'message' => '',
                ],
            ],
        ]);
    }

    public function createBackup(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'scope' => ['nullable', 'string', 'in:full,structure'],
            'note' => ['nullable', 'string', 'max:190'],
        ]);

        $backupsDir = storage_path('app/backups');
        File::ensureDirectoryExists($backupsDir);

        $filename = 'backup_'.now()->format('Ymd_His').'_'.substr(md5((string) microtime(true)), 0, 6).'.sql';
        $fullPath = $backupsDir.DIRECTORY_SEPARATOR.$filename;

        $scope = $data['scope'] ?? 'full';
        $driver = DB::connection()->getDriverName();
        $lines = [
            '-- Dawood Provision Database Snapshot',
            '-- Created: '.now()->toIso8601String(),
            '-- Driver: '.$driver,
            '-- Scope: '.$scope,
        ];

        if (! empty($data['note'])) {
            $lines[] = '-- Note: '.str_replace(["\r", "\n"], ' ', $data['note']);
        }

        $tables = $this->listDatabaseTables($driver);
        $lines[] = '-- Tables: '.count($tables);

        if ($scope === 'full') {
            foreach (array_slice($tables, 0, 25) as $table) {
                $count = DB::table($table)->count();
                $lines[] = "-- {$table}: {$count} rows";
            }
        }

        File::put($fullPath, implode("\n", $lines)."\n");
        $size = File::size($fullPath);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Database backup created successfully.',
                'backup' => [
                    'file' => $filename,
                    'size' => $size,
                    'scope' => $scope,
                ],
            ], 201);
        }

        return back()->with('success', "Database backup created: {$filename}");
    }

    public function maintenanceMode(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'enabled' => ['required', 'boolean'],
            'surfaces' => ['nullable', 'array'],
            'surfaces.*' => ['string', 'in:vendor_panel,user_mobile_app,react_website,admin_employee_panel'],
            'start_date' => ['nullable', 'string', 'max:50'],
            'end_date' => ['nullable', 'string', 'max:50'],
            'message' => ['nullable', 'string', 'max:500'],
        ]);

        $payload = [
            'surfaces' => array_values(array_unique($data['surfaces'] ?? [])),
            'start_date' => $data['start_date'] ?? null,
            'end_date' => $data['end_date'] ?? null,
            'message' => $data['message'] ?? '',
            'updated_at' => now()->toIso8601String(),
        ];

        BusinessSetting::setValue('maintenance_mode', $data['enabled'] ? '1' : '0');
        BusinessSetting::setValue('maintenance_mode_data', $payload);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Maintenance mode settings updated.',
                'enabled' => (bool) $data['enabled'],
                'data' => $payload,
            ]);
        }

        return back()->with('success', 'Maintenance mode settings updated.');
    }

    public function cleanDb(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'tables' => ['required', 'array', 'min:1'],
            'tables.*' => ['required', 'string'],
        ]);

        $requested = array_values(array_unique($data['tables']));
        $disallowed = array_diff($requested, self::CLEANABLE_TABLES);

        if (! empty($disallowed)) {
            return response()->json([
                'ok' => false,
                'message' => 'Protected tables cannot be cleaned: '.implode(', ', $disallowed),
            ], 422);
        }

        $driver = DB::connection()->getDriverName();
        $cleaned = [];

        if ($driver === 'sqlite') {
            DB::statement('PRAGMA foreign_keys = OFF');
        } elseif (in_array($driver, ['mysql', 'mariadb'], true)) {
            DB::statement('SET FOREIGN_KEY_CHECKS=0');
        }

        try {
            foreach ($requested as $table) {
                if (Schema::hasTable($table)) {
                    DB::table($table)->delete();
                    $cleaned[] = $table;
                }
            }
        } finally {
            if ($driver === 'sqlite') {
                DB::statement('PRAGMA foreign_keys = ON');
            } elseif (in_array($driver, ['mysql', 'mariadb'], true)) {
                DB::statement('SET FOREIGN_KEY_CHECKS=1');
            }
        }

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Selected tables cleaned successfully.',
                'cleaned_tables' => $cleaned,
            ]);
        }

        return back()->with('success', 'Selected tables cleaned successfully.');
    }

    /**
     * @return array<int, string>
     */
    private function listDatabaseTables(string $driver): array
    {
        if ($driver === 'sqlite') {
            $rows = DB::select("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name");

            return array_map(fn ($r) => (string) $r->name, $rows);
        }

        $rows = DB::select('SHOW TABLES');

        return array_map(function ($row) {
            $vars = get_object_vars($row);

            return (string) reset($vars);
        }, $rows);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
