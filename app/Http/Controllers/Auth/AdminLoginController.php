<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Services\Admin\AdminLoginUrlService;
use App\Services\Admin\AdminService;
use App\Services\Auth\RecaptchaService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class AdminLoginController extends Controller
{
    public function __construct(
        private readonly AdminService $adminService,
        private readonly RecaptchaService $recaptchaService,
    ) {
    }

    public function showLogin(string $tab): Response
    {
        $role = AdminLoginUrlService::resolveRoleForTab($tab);
        abort_if($role === null, 404);

        if (Auth::guard('admin')->check()) {
            redirect()->route('admin.dashboard')->send();
        }

        $captcha = $this->recaptchaService->isGoogleRecaptchaActive()
            ? null
            : $this->recaptchaService->generateBuiltInCaptcha();

        return Inertia::render('Auth/Login', [
            'role' => $role,
            'tab' => $tab,
            'recaptcha' => [
                'googleActive' => $this->recaptchaService->isGoogleRecaptchaActive(),
                'siteKey' => $this->recaptchaService->config()['site_key'],
            ],
            'captcha' => $captcha,
        ]);
    }

    public function submit(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string', 'min:6'],
            'role' => ['required', 'in:admin,admin_employee'],
            'remember' => ['nullable', 'boolean'],
        ]);

        $ipKey = 'login-attempts:'.$request->ip();
        if (RateLimiter::tooManyAttempts($ipKey, 5)) {
            $seconds = RateLimiter::availableIn($ipKey);
            return back()->withErrors([
                'email' => "Too many login attempts. Please retry in {$seconds} seconds.",
            ]);
        }

        if (! $this->recaptchaService->verify($request)) {
            return back()->withErrors([
                'custome_recaptcha' => 'Captcha verification failed. Please try again.',
            ]);
        }

        $roleValid = $data['role'] === 'admin'
            ? $this->adminService->superAdminExistsWithEmail($data['email'])
            : $this->adminService->employeeExistsWithEmail($data['email']);

        if (! $roleValid) {
            RateLimiter::hit($ipKey, 120);
            return back()->withErrors([
                'email' => 'No matching account found for this login portal.',
            ]);
        }

        $remember = (bool) ($data['remember'] ?? false);
        if (! Auth::guard('admin')->attempt(['email' => $data['email'], 'password' => $data['password']], $remember)) {
            RateLimiter::hit($ipKey, 120);
            return back()->withErrors([
                'password' => 'Invalid credentials provided.',
            ]);
        }

        RateLimiter::clear($ipKey);
        $request->session()->regenerate();

        /** @var Admin $admin */
        $admin = Auth::guard('admin')->user();
        $token = Str::random(60);
        $admin->is_logged_in = 1;
        $admin->login_remember_token = $token;
        $admin->save();

        $request->session()->put('login_remember_token', $token);

        return redirect()->intended(route('admin.dashboard'));
    }

    public function logout(Request $request): RedirectResponse
    {
        $roleId = Auth::guard('admin')->user()?->role_id;
        Auth::guard('admin')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        $tab = ($roleId !== null && $roleId > 1)
            ? AdminLoginUrlService::employeeSlug()
            : AdminLoginUrlService::adminSlug();

        return redirect()->route('login', ['tab' => $tab]);
    }
}
