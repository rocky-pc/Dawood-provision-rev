<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\Order;
use App\Rules\StrongPassword;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SystemController extends Controller
{
    public function profile(): Response
    {
        /** @var Admin $admin */
        $admin = Auth::guard('admin')->user();

        return Inertia::render('Profile/Settings', [
            'admin' => [
                'id' => $admin->id,
                'f_name' => $admin->f_name,
                'l_name' => $admin->l_name,
                'email' => $admin->email,
                'phone' => $admin->phone,
                'image' => $admin->image,
            ],
        ]);
    }

    public function updateProfile(Request $request): RedirectResponse
    {
        /** @var Admin $admin */
        $admin = Auth::guard('admin')->user();

        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:100', Rule::unique('admins', 'email')->ignore($admin->id)],
            'phone' => ['required', 'string', 'max:20', Rule::unique('admins', 'phone')->ignore($admin->id)],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $emailChanged = $admin->email !== $data['email'];
        $admin->f_name = $data['f_name'];
        $admin->l_name = $data['l_name'];
        $admin->email = $data['email'];
        $admin->phone = $data['phone'];

        if ($request->hasFile('image')) {
            $admin->image = FileStorage::uploadImage('admin', $request->file('image'), $admin->image);
        }

        if ($emailChanged) {
            $token = Str::random(60);
            $admin->login_remember_token = $token;
            $request->session()->put('login_remember_token', $token);
        }

        $admin->save();

        return back()->with('success', 'Profile updated successfully.');
    }

    public function updatePassword(Request $request): RedirectResponse
    {
        /** @var Admin $admin */
        $admin = Auth::guard('admin')->user();

        $data = $request->validate([
            'password' => StrongPassword::rules('required'),
            'confirm_password' => ['required', 'same:password'],
        ]);

        $token = Str::random(60);
        $admin->password = Hash::make($data['password']);
        $admin->login_remember_token = $token;
        $admin->save();

        $request->session()->put('login_remember_token', $token);

        return back()->with('success', 'Password changed successfully.');
    }

    public function storeData(): JsonResponse
    {
        $newOrders = Order::query()
            ->where('checked', 0)
            ->count();

        return response()->json([
            'new_orders' => $newOrders,
        ]);
    }

    public function setSiteDirection(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'direction' => ['required', 'in:ltr,rtl'],
        ]);

        $request->session()->put('site_direction', $data['direction']);

        return back();
    }
}
