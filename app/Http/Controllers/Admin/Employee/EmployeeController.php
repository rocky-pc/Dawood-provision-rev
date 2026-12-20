<?php

namespace App\Http\Controllers\Admin\Employee;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\AdminRole;
use App\Models\Zone;
use App\Rules\StrongPassword;
use App\Support\FileStorage;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class EmployeeController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));

        $employees = Admin::query()
            ->with(['role', 'zones'])
            ->where('role_id', '>', 1)
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('f_name', 'like', "%{$search}%")
                        ->orWhere('l_name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Employees/Staff', [
            'employees' => $employees,
            'roles' => AdminRole::query()->where('id', '>', 1)->where('status', 1)->get(['id', 'name']),
            'zones' => Zone::query()->orderBy('name')->get(['id', 'name']),
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:100', 'unique:admins,email'],
            'phone' => ['required', 'string', 'max:20', 'unique:admins,phone'],
            'role_id' => ['required', 'integer', 'min:2', 'exists:admin_roles,id'],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'password' => StrongPassword::rules('required'),
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('admin', $request->file('image'))
            : null;

        Admin::query()->create([
            'f_name' => $data['f_name'],
            'l_name' => $data['l_name'],
            'email' => $data['email'],
            'phone' => $data['phone'],
            'role_id' => $data['role_id'],
            'zone_id' => $data['zone_id'] ?? null,
            'password' => Hash::make($data['password']),
            'image' => $image,
            'is_logged_in' => 1,
            'login_remember_token' => Str::random(60),
        ]);

        return back()->with('success', 'Employee created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse
    {
        $employee = Admin::query()->where('role_id', '>', 1)->findOrFail($id);

        $data = $request->validate([
            'f_name' => ['required', 'string', 'max:100'],
            'l_name' => ['required', 'string', 'max:100'],
            'email' => ['required', 'email', 'max:100', Rule::unique('admins', 'email')->ignore($employee->id)],
            'phone' => ['required', 'string', 'max:20', Rule::unique('admins', 'phone')->ignore($employee->id)],
            'role_id' => ['required', 'integer', 'min:2', 'exists:admin_roles,id'],
            'zone_id' => ['nullable', 'integer', 'exists:zones,id'],
            'password' => ['nullable', ...StrongPassword::rules('nullable')],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $employee->f_name = $data['f_name'];
        $employee->l_name = $data['l_name'];
        $employee->email = $data['email'];
        $employee->phone = $data['phone'];
        $employee->role_id = $data['role_id'];
        $employee->zone_id = $data['zone_id'] ?? null;

        if (! empty($data['password'])) {
            $employee->password = Hash::make($data['password']);
            $employee->login_remember_token = Str::random(60);
        }

        if ($request->hasFile('image')) {
            $employee->image = FileStorage::uploadImage('admin', $request->file('image'), $employee->image);
        }

        $employee->save();

        return back()->with('success', 'Employee updated successfully.');
    }

    public function destroy(int $id): RedirectResponse
    {
        $employee = Admin::query()->where('role_id', '>', 1)->findOrFail($id);
        $employee->delete();

        return back()->with('success', 'Employee removed.');
    }

    public function export(string $type)
    {
        $rows = Admin::query()
            ->with(['role', 'zones'])
            ->where('role_id', '>', 1)
            ->orderBy('id')
            ->get()
            ->map(fn (Admin $a) => [
                'ID' => $a->id,
                'First Name' => $a->f_name,
                'Last Name' => $a->l_name,
                'Email' => $a->email,
                'Phone' => $a->phone,
                'Role' => $a->role?->name ?? '',
                'Zone' => $a->zones?->name ?? 'All Zones',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';
        return (new FastExcel($rows))->download("admin_employees.{$ext}");
    }
}
