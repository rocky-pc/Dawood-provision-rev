<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Symfony\Component\HttpFoundation\Response;

class AdminMiddleware
{
    public function handle(Request $request, Closure $next): Response
    {
        $guard = Auth::guard('admin');

        if (! $guard->check()) {
            return $this->unauthenticatedRedirect($request);
        }

        $admin = $guard->user();

        if (! $admin || (int) $admin->is_logged_in !== 1) {
            $guard->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return $this->unauthenticatedRedirect($request, $admin?->role_id);
        }

        $sessionToken = (string) $request->session()->get('login_remember_token', '');
        $dbToken = (string) ($admin->login_remember_token ?? '');

        if ($dbToken !== '' && ! hash_equals($dbToken, $sessionToken)) {
            $roleId = $admin->role_id;
            $guard->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return $this->unauthenticatedRedirect($request, $roleId);
        }

        return $next($request);
    }

    private function unauthenticatedRedirect(Request $request, ?int $roleId = null): Response
    {
        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $tab = ($roleId !== null && $roleId > 1)
            ? \App\Services\Admin\AdminLoginUrlService::employeeSlug()
            : \App\Services\Admin\AdminLoginUrlService::adminSlug();

        return redirect()->route('login', ['tab' => $tab]);
    }
}
