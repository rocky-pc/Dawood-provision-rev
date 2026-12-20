<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Rules\StrongPassword;
use App\Services\Admin\AdminLoginUrlService;
use App\Services\Auth\PasswordResetService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Inertia\Inertia;
use Inertia\Response;

class PasswordResetController extends Controller
{
    public function __construct(private readonly PasswordResetService $resetService)
    {
    }

    public function showRequestForm(): Response
    {
        return Inertia::render('Auth/ForgotPassword', [
            'loginUrl' => route('login', ['tab' => AdminLoginUrlService::adminSlug()]),
        ]);
    }

    public function sendReset(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
        ]);

        $ipKey = 'admin-reset-password:'.$request->ip();
        if (RateLimiter::tooManyAttempts($ipKey, 2)) {
            $seconds = RateLimiter::availableIn($ipKey);
            return back()->withErrors(['email' => "Please wait {$seconds} seconds before requesting another reset."]);
        }

        RateLimiter::hit($ipKey, 3600);

        $admin = Admin::query()
            ->where('email', $data['email'])
            ->where('role_id', 1)
            ->first();

        if (! $admin) {
            return back()->with('success', 'If the Super Admin email exists, a reset link has been generated.');
        }

        $token = $this->resetService->createResetToken($admin);

        return redirect()->route('password.reset.form', ['token' => $token])
            ->with('success', 'Reset token verified for local administration.');
    }

    public function showResetOrOtp(Request $request): Response|RedirectResponse
    {
        $token = (string) $request->query('token', '');
        $reset = $this->resetService->validateToken($token);

        if (! $reset) {
            return redirect()->route('login', ['tab' => AdminLoginUrlService::adminSlug()])
                ->with('error', 'Password reset token is invalid or expired.');
        }

        return Inertia::render('Auth/ResetPassword', [
            'token' => $token,
            'email' => $reset->email,
        ]);
    }

    public function verifyOtp(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'phone' => ['required', 'string'],
            'otp' => ['required', 'string'],
            'token' => ['required', 'string'],
        ]);

        if (! $this->resetService->verifyOtp($data['phone'], $data['otp'])) {
            return back()->withErrors(['otp' => 'Invalid or expired OTP code.']);
        }

        return redirect()->route('password.reset.form', ['token' => $data['token'], 'verified' => 1]);
    }

    public function resendOtp(Request $request): JsonResponse
    {
        $phone = (string) $request->query('phone', '');
        if ($phone === '') {
            return response()->json(['otp_fail' => 'Phone number is required.'], 422);
        }

        $this->resetService->createOtpForPhone($phone);
        return response()->json(['success' => 'otp_send']);
    }

    public function submitNewPassword(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'token' => ['required', 'string'],
            'password' => StrongPassword::rules('required'),
            'confirm_password' => ['required', 'same:password'],
        ]);

        $reset = $this->resetService->validateToken($data['token']);
        if (! $reset) {
            return back()->withErrors(['token' => 'Reset token is invalid or expired.']);
        }

        $this->resetService->resetAdminPassword($reset, $data['password']);

        return redirect()->route('login', ['tab' => AdminLoginUrlService::adminSlug()])
            ->with('success', 'Password updated successfully. Please sign in.');
    }
}
