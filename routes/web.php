<?php

use App\Http\Controllers\Auth\AdminLoginController;
use App\Http\Controllers\Auth\CaptchaController;
use App\Http\Controllers\Auth\PasswordResetController;
use App\Services\Admin\AdminLoginUrlService;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    if (auth('admin')->check()) {
        return redirect()->route('admin.dashboard');
    }

    return redirect()->route('login', ['tab' => AdminLoginUrlService::adminSlug()]);
})->name('home');

Route::get('/login/{tab}', [AdminLoginController::class, 'showLogin'])->name('login');
Route::post('/login_submit', [AdminLoginController::class, 'submit'])->name('login.submit');
Route::match(['get', 'post'], '/logout', [AdminLoginController::class, 'logout'])->name('logout');

Route::get('/reload-captcha', [CaptchaController::class, 'reload'])->name('captcha.reload');
Route::post('/recaptcha-preflight', [CaptchaController::class, 'preflight'])->middleware('throttle:30,1')->name('captcha.preflight');

Route::get('/forgot-password', [PasswordResetController::class, 'showRequestForm'])->name('password.request');
Route::post('/reset-password', [PasswordResetController::class, 'sendReset'])->middleware('throttle:3,60')->name('password.email');
Route::get('/password-reset', [PasswordResetController::class, 'showResetOrOtp'])->name('password.reset.form');
Route::post('/verify-otp', [PasswordResetController::class, 'verifyOtp'])->name('password.verify.otp');
Route::get('/otp-resent', [PasswordResetController::class, 'resendOtp'])->name('password.otp.resend');
Route::post('/reset-password-submit', [PasswordResetController::class, 'submitNewPassword'])->name('password.reset.submit');

require __DIR__.'/admin.php';
require __DIR__.'/taxvat.php';
