<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\AddOn;
use App\Models\AddonCategory;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class AddonCategoryController extends Controller
{
    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'status' => ['nullable', 'boolean'],
        ]);

        $category = AddonCategory::query()->create([
            'name' => $data['name'],
            'module_id' => $data['module_id'] ?? config('module.current_module_id'),
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'slug' => Str::slug($data['name']) . '-' . Str::lower(Str::random(4)),
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Addon category created.', 'addonCategory' => $category], 201);
        }

        return back()->with('success', 'Addon category created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = AddonCategory::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'status' => ['nullable', 'boolean'],
        ]);

        $category->update([
            'name' => $data['name'],
            'module_id' => array_key_exists('module_id', $data) ? $data['module_id'] : $category->module_id,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $category->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Addon category updated.', 'addonCategory' => $category->fresh()]);
        }

        return back()->with('success', 'Addon category updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = AddonCategory::query()->findOrFail($id);

        AddOn::query()->where('addon_category_id', $category->id)->update(['addon_category_id' => null]);
        $category->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Addon category deleted.']);
        }

        return back()->with('success', 'Addon category deleted.');
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
