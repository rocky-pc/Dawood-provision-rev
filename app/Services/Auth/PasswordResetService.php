<?php

namespace App\Services\Auth;

use App\Models\Admin;
use App\Models\PasswordReset;
use App\Models\PhoneVerification;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class PasswordResetService
{
    public function createResetToken(Admin $admin): string
    {
        $token = Str::random(64);
        PasswordReset::query()->updateOrCreate(
            ['email' => $admin->email, 'created_by' => 'admin'],
            [
                'token' => $token,
                'phone' => $admin->phone,
                'created_at' => now(),
                'otp_hit_count' => 0,
                'is_blocked' => 0,
                'is_temp_blocked' => 0,
            ]
        );

        return $token;
    }

    public function validateToken(string $token): ?PasswordReset
    {
        $reset = PasswordReset::query()
            ->where('token', $token)
            ->where('created_by', 'admin')
            ->first();

        if (! $reset || ! $reset->created_at || now()->diffInMinutes($reset->created_at) > 60) {
            return null;
        }

        return $reset;
    }

    public function createOtpForPhone(string $phone): string
    {
        $otp = (string) random_int(10000, 99999);
        PhoneVerification::query()->updateOrCreate(
            ['phone' => $phone, 'tenant_id' => 0, 'sub_tenant_id' => 0],
            [
                'token' => $otp,
                'otp_hit_count' => 0,
                'is_blocked' => 0,
                'is_temp_blocked' => 0,
                'created_at' => now(),
                'updated_at' => now(),
            ]
        );

        return $otp;
    }

    public function verifyOtp(string $phone, string $otp): bool
    {
        $row = PhoneVerification::query()
            ->where('phone', $phone)
            ->where('token', $otp)
            ->first();

        if (! $row) {
            return false;
        }

        $row->delete();
        return true;
    }

    public function resetAdminPassword(PasswordReset $reset, string $newPassword): Admin
    {
        $admin = Admin::query()
            ->where('email', $reset->email)
            ->where('role_id', 1)
            ->firstOrFail();

        $admin->password = Hash::make($newPassword);
        $admin->login_remember_token = Str::random(60);
        $admin->save();

        $reset->delete();

        return $admin;
    }
}
