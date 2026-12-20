<?php

namespace App\Http\Middleware;

use App\Models\BusinessSetting;
use App\Models\Module;
use App\Services\Admin\AdminService;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $adminService = app(AdminService::class);
        $admin = $adminService->current();
        $activeModule = app()->bound('current_module') ? app('current_module') : null;

        $modules = [];
        try {
            $modules = Module::query()
                ->where('status', 1)
                ->orderBy('id')
                ->get(['id', 'module_name', 'module_type', 'icon', 'thumbnail'])
                ->toArray();
        } catch (\Throwable) {
            $modules = [];
        }

        $businessName = 'Dawood Provision';
        $languages = [['code' => 'en', 'label' => 'English', 'direction' => 'ltr']];
        try {
            $nameSetting = BusinessSetting::query()->where('key', 'business_name')->value('value');
            if ($nameSetting) {
                $businessName = $nameSetting;
            }
            $langJson = BusinessSetting::query()->where('key', 'system_language')->value('value');
            if ($langJson) {
                $decoded = json_decode((string) $langJson, true);
                if (is_array($decoded) && ! empty($decoded)) {
                    $languages = $decoded;
                }
            }
        } catch (\Throwable) {
            // fallback defaults before DB seeded
        }

        $moduleType = $activeModule?->module_type ?? 'grocery';

        return [
            ...parent::share($request),
            'appName' => $businessName,
            'auth' => [
                'user' => $admin ? [
                    'id' => $admin->id,
                    'f_name' => $admin->f_name,
                    'l_name' => $admin->l_name,
                    'email' => $admin->email,
                    'phone' => $admin->phone,
                    'image' => $admin->image,
                    'role_id' => (int) $admin->role_id,
                    'role_name' => $admin->role?->name ?? 'Admin',
                    'zone_id' => $admin->zone_id,
                    'is_super_admin' => (int) $admin->role_id === 1,
                ] : null,
                'permissions' => $admin ? $adminService->grantedPermissions($admin) : [],
            ],
            'activeModule' => $activeModule ? [
                'id' => $activeModule->id,
                'module_name' => $activeModule->module_name,
                'module_type' => $moduleType,
                'capabilities' => config("module.{$moduleType}", config('module.grocery')),
            ] : null,
            'modules' => $modules,
            'languages' => $languages,
            'siteDirection' => $request->session()->get('site_direction', 'ltr'),
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'warning' => fn () => $request->session()->get('warning'),
            ],
        ];
    }
}
