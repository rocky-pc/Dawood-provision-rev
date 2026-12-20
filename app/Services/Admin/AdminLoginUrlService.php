<?php

namespace App\Services\Admin;

use App\Models\DataSetting;

class AdminLoginUrlService
{
    public static function adminSlug(): string
    {
        return self::getSlug('admin_login_url', 'admin');
    }

    public static function employeeSlug(): string
    {
        return self::getSlug('admin_employee_login_url', 'admin-employee');
    }

    public static function resolveRoleForTab(string $tab): ?string
    {
        if ($tab === self::adminSlug()) {
            return 'admin';
        }
        if ($tab === self::employeeSlug()) {
            return 'admin_employee';
        }
        return null;
    }

    private static function getSlug(string $key, string $default): string
    {
        try {
            $val = DataSetting::query()
                ->where('type', 'login_admin')
                ->where('key', $key)
                ->value('value');

            return $val ? (string) $val : $default;
        } catch (\Throwable) {
            return $default;
        }
    }
}
