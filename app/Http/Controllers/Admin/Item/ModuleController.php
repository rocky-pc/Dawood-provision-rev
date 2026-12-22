<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Models\ModuleType;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ModuleController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleType = trim((string) $request->query('module_type', ''));

        $modules = Module::query()
            ->withCount(['stores', 'items', 'categories'])
            ->when($moduleType !== '', fn ($q) => $q->where('module_type', $moduleType))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('module_name', 'like', "%{$search}%")
                        ->orWhere('module_type', 'like', "%{$search}%");
                });
            })
            ->orderBy('id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Catalog/Modules', [
            'modules' => $modules,
            'moduleTypes' => ModuleType::query()->orderBy('id')->get(['id', 'type', 'description']),
            'filters' => [
                'search' => $search,
                'module_type' => $moduleType,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $allowedTypes = config('module.module_type', ['grocery', 'food', 'pharmacy', 'ecommerce', 'parcel']);

        $data = $request->validate([
            'module_name' => ['required', 'string', 'max:191', 'unique:modules,module_name'],
            'module_type' => ['required', 'string', Rule::in($allowedTypes)],
            'description' => ['nullable', 'string'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'theme_id' => ['nullable', 'integer', 'min:1'],
            'all_zone_service' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'icon' => ['nullable', 'image', 'max:2048'],
            'thumbnail' => ['nullable', 'image', 'max:2048'],
        ]);

        $icon = $request->hasFile('icon') ? FileStorage::uploadImage('module', $request->file('icon')) : null;
        $thumbnail = $request->hasFile('thumbnail') ? FileStorage::uploadImage('module', $request->file('thumbnail')) : null;

        $module = Module::query()->create([
            'module_name' => $data['module_name'],
            'module_type' => $data['module_type'],
            'description' => $data['description'] ?? null,
            'short_description' => $data['short_description'] ?? null,
            'theme_id' => (int) ($data['theme_id'] ?? 1),
            'all_zone_service' => (bool) ($data['all_zone_service'] ?? false),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'icon' => $icon,
            'thumbnail' => $thumbnail,
            'slug' => Str::slug($data['module_name']),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Module created successfully.', 'module' => $module], 201);
        }

        return back()->with('success', 'Module created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $module = Module::query()->findOrFail($id);
        $allowedTypes = config('module.module_type', ['grocery', 'food', 'pharmacy', 'ecommerce', 'parcel']);

        $data = $request->validate([
            'module_name' => ['required', 'string', 'max:191', Rule::unique('modules', 'module_name')->ignore($module->id)],
            'module_type' => ['sometimes', 'string', Rule::in($allowedTypes)],
            'description' => ['nullable', 'string'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'theme_id' => ['nullable', 'integer', 'min:1'],
            'all_zone_service' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'icon' => ['nullable', 'image', 'max:2048'],
            'thumbnail' => ['nullable', 'image', 'max:2048'],
        ]);

        $icon = $request->hasFile('icon')
            ? FileStorage::uploadImage('module', $request->file('icon'), $module->icon)
            : $module->icon;

        $thumbnail = $request->hasFile('thumbnail')
            ? FileStorage::uploadImage('module', $request->file('thumbnail'), $module->thumbnail)
            : $module->thumbnail;

        $module->update([
            'module_name' => $data['module_name'],
            'module_type' => $data['module_type'] ?? $module->module_type,
            'description' => array_key_exists('description', $data) ? $data['description'] : $module->description,
            'short_description' => array_key_exists('short_description', $data) ? $data['short_description'] : $module->short_description,
            'theme_id' => array_key_exists('theme_id', $data) ? (int) $data['theme_id'] : $module->theme_id,
            'all_zone_service' => array_key_exists('all_zone_service', $data) ? (bool) $data['all_zone_service'] : $module->all_zone_service,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $module->status,
            'icon' => $icon,
            'thumbnail' => $thumbnail,
            'slug' => $module->slug ?: Str::slug($data['module_name']),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Module updated successfully.', 'module' => $module->fresh()]);
        }

        return back()->with('success', 'Module updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $module = Module::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $next = array_key_exists('status', $data) ? (bool) $data['status'] : ! $module->status;

        if (! $next && Module::query()->where('status', true)->whereKeyNot($module->id)->count() === 0) {
            $message = 'At least one business module must remain active.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        $module->status = $next;
        $module->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $module->status]);
        }

        return back()->with('success', 'Module status updated.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
