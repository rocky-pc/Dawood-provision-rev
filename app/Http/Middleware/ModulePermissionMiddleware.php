<?php

namespace App\Http\Middleware;

use App\Services\Admin\AdminService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ModulePermissionMiddleware
{
    public function __construct(private readonly AdminService $adminService)
    {
    }

    public function handle(Request $request, Closure $next, string $module, ?string $scope = null): Response
    {
        if ($this->adminService->modulePermission($module)) {
            return $next($request);
        }

        if ($scope === 'shared' && (auth('vendor')->check() || auth('vendor_employee')->check())) {
            return $next($request);
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => 'Access denied. Missing permission: '.$module], 403);
        }

        return redirect()->route('admin.dashboard')->with('error', 'Access denied for module: '.$module);
    }
}
