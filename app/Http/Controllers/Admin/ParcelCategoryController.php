<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Module;
use App\Models\ParcelCategory;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ParcelCategoryController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $this->resolveParcelModuleId($request);

        $categories = ParcelCategory::query()
            ->when($moduleId, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(25)
            ->withQueryString();

        return Inertia::render('Parcel/Categories', [
            'categories' => $categories,
            'filters' => ['search' => $search],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:191', 'unique:parcel_categories,name'],
            'description' => ['nullable', 'string'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'charge' => ['nullable', 'numeric', 'min:0'],
            'parcel_per_km_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'parcel_minimum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $moduleId = (int) ($data['module_id'] ?? $this->resolveParcelModuleId($request) ?? 1);
        $image = $request->hasFile('image') ? FileStorage::uploadImage('parcel_category', $request->file('image')) : null;

        $category = ParcelCategory::query()->create([
            'name' => trim($data['name']),
            'description' => trim((string) ($data['description'] ?? '')),
            'module_id' => $moduleId,
            'charge' => (float) ($data['charge'] ?? 0),
            'parcel_per_km_shipping_charge' => isset($data['parcel_per_km_shipping_charge']) ? (float) $data['parcel_per_km_shipping_charge'] : null,
            'parcel_minimum_shipping_charge' => isset($data['parcel_minimum_shipping_charge']) ? (float) $data['parcel_minimum_shipping_charge'] : null,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'orders_count' => 0,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel category created.', 'category' => $category], 201);
        }

        return back()->with('success', 'Parcel category created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = ParcelCategory::query()->findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:191', Rule::unique('parcel_categories', 'name')->ignore($category->id)],
            'description' => ['nullable', 'string'],
            'charge' => ['nullable', 'numeric', 'min:0'],
            'parcel_per_km_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'parcel_minimum_shipping_charge' => ['nullable', 'numeric', 'min:0'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('parcel_category', $request->file('image'), $category->image)
            : $category->image;

        $category->update([
            'name' => trim($data['name']),
            'description' => array_key_exists('description', $data) ? trim((string) ($data['description'] ?? '')) : $category->description,
            'charge' => array_key_exists('charge', $data) ? (float) ($data['charge'] ?? 0) : $category->charge,
            'parcel_per_km_shipping_charge' => array_key_exists('parcel_per_km_shipping_charge', $data) ? $data['parcel_per_km_shipping_charge'] : $category->parcel_per_km_shipping_charge,
            'parcel_minimum_shipping_charge' => array_key_exists('parcel_minimum_shipping_charge', $data) ? $data['parcel_minimum_shipping_charge'] : $category->parcel_minimum_shipping_charge,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $category->status,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel category updated.', 'category' => $category]);
        }

        return back()->with('success', 'Parcel category updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = ParcelCategory::query()->findOrFail($id);
        $category->status = $request->has('status')
            ? $request->boolean('status')
            : ! (bool) $category->status;
        $category->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $category->status]);
        }

        return back()->with('success', 'Parcel category status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $category = ParcelCategory::query()->findOrFail($id);
        $category->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Parcel category deleted.']);
        }

        return back()->with('success', 'Parcel category deleted.');
    }

    private function resolveParcelModuleId(Request $request): ?int
    {
        if ($request->query('module_id')) {
            return (int) $request->query('module_id');
        }

        $parcelId = Module::query()->where('module_type', 'parcel')->value('id');
        if ($parcelId) {
            return (int) $parcelId;
        }

        return app()->bound('current_module') ? (int) app('current_module')->id : null;
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
