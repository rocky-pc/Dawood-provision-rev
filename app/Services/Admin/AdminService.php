<?php

namespace App\Services\Admin;

use App\Models\Admin;
use App\Navigation\AdminPermissionRegistry;
use Illuminate\Support\Facades\Auth;

class AdminService
{
    public function current(): ?Admin
    {
        $user = Auth::guard('admin')->user();
        return $user instanceof Admin ? $user : null;
    }

    public function modulePermission(string $permission): bool
    {
        $admin = $this->current();
        if (! $admin || ! $admin->role) {
            return false;
        }

        // Zone-scoped admins cannot manage global zones even if role_id === 1
        if ($permission === 'zone' && $admin->zone_id !== null) {
            return false;
        }

        if ((int) $admin->role_id === 1) {
            return true;
        }

        $modules = $admin->role->modules;
        if (is_string($modules)) {
            $modules = json_decode($modules, true) ?: [];
        }

        return is_array($modules) && in_array($permission, $modules, true);
    }

    public function grantedPermissions(?Admin $admin = null): array
    {
        $admin ??= $this->current();
        if (! $admin || ! $admin->role) {
            return [];
        }

        if ((int) $admin->role_id === 1) {
            $all = AdminPermissionRegistry::allKeys();
            if ($admin->zone_id !== null) {
                $all = array_values(array_diff($all, ['zone']));
            }
            return $all;
        }

        $modules = $admin->role->modules;
        if (is_string($modules)) {
            $modules = json_decode($modules, true) ?: [];
        }

        return is_array($modules) ? array_values($modules) : [];
    }

    public function superAdminExistsWithEmail(string $email): bool
    {
        return Admin::query()
            ->where('email', $email)
            ->where('role_id', 1)
            ->exists();
    }

    public function employeeExistsWithEmail(string $email): bool
    {
        return Admin::query()
            ->where('email', $email)
            ->where('role_id', '>', 1)
            ->exists();
    }
}
