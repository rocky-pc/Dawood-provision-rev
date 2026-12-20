<?php

namespace App\Http\Controllers\Admin\Employee;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\AdminRole;
use App\Navigation\AdminPermissionRegistry;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class CustomRoleController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $roles = AdminRole::query()
            ->where('id', '>', 1)
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->withCount('employees')
            ->orderByDesc('id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('Employees/Roles', [
            'roles' => $roles,
            'permissionGroups' => AdminPermissionRegistry::GROUPS,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'modules' => ['required', 'array', 'min:1'],
            'modules.*' => ['string'],
        ]);

        $validModules = array_values(array_filter($data['modules'], fn ($m) => AdminPermissionRegistry::isValid($m)));
        if (empty($validModules)) {
            return back()->withErrors(['modules' => 'Select at least one valid permission.']);
        }

        AdminRole::query()->create([
            'name' => $data['name'],
            'modules' => json_encode($validModules),
            'status' => 1,
        ]);

        return back()->with('success', 'Custom role created.');
    }

    public function update(Request $request, int $id): RedirectResponse
    {
        abort_if($id <= 1, 403, 'Super Admin role cannot be modified.');

        $role = AdminRole::query()->findOrFail($id);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:100'],
            'modules' => ['required', 'array', 'min:1'],
            'modules.*' => ['string'],
        ]);

        $validModules = array_values(array_filter($data['modules'], fn ($m) => AdminPermissionRegistry::isValid($m)));
        $role->update([
            'name' => $data['name'],
            'modules' => json_encode($validModules),
        ]);

        return back()->with('success', 'Custom role updated.');
    }

    public function destroy(int $id): RedirectResponse
    {
        abort_if($id <= 1, 403);

        $role = AdminRole::query()->findOrFail($id);
        if (Admin::query()->where('role_id', $role->id)->exists()) {
            return back()->with('error', 'Cannot delete role because employees are currently assigned to it.');
        }

        $role->delete();

        return back()->with('success', 'Custom role deleted.');
    }
}
