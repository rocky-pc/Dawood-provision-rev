<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\BusinessSetting;
use App\Models\Module;
use App\Models\Store;
use App\Models\StoreCategory;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class StoreCategoryController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : null;
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $storeCategories = StoreCategory::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($storeId, fn ($q) => $q->where('store_id', $storeId))
            ->when($scopedZoneId, function ($q) use ($scopedZoneId) {
                $q->whereExists(function ($sub) use ($scopedZoneId) {
                    $sub->selectRaw('1')
                        ->from('stores')
                        ->whereColumn('stores.id', 'store_categories.store_id')
                        ->where('stores.zone_id', $scopedZoneId);
                });
            })
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('priority')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $storesMap = Store::withoutGlobalScopes()
            ->whereIn('id', $storeCategories->getCollection()->pluck('store_id')->filter()->unique())
            ->pluck('name', 'id');

        $storeCategories->through(function (StoreCategory $row) use ($storesMap) {
            $row->setAttribute('store_name', $storesMap->get($row->store_id));

            return $row;
        });

        $stores = Store::withoutGlobalScopes()
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->orderBy('name')
            ->get(['id', 'name', 'module_id']);

        return Inertia::render('Catalog/StoreCategories', [
            'storeCategories' => $storeCategories,
            'stores' => $stores,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name']),
            'featureEnabled' => (bool) (BusinessSetting::query()->where('key', 'store_category_status')->value('value') ?? 0),
            'filters' => [
                'search' => $search,
                'store_id' => $storeId,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'priority' => ['nullable', 'integer', 'min:0', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $store = Store::withoutGlobalScopes()->findOrFail($data['store_id']);
        $admin = Auth::guard('admin')->user();
        if ($admin?->zone_id !== null && (int) $store->zone_id !== (int) $admin->zone_id) {
            abort(403, 'Cannot create store category outside your assigned zone.');
        }

        $image = $request->hasFile('image') ? FileStorage::uploadImage('store-category', $request->file('image')) : null;

        $storeCategory = StoreCategory::query()->create([
            'store_id' => $store->id,
            'module_id' => (int) ($data['module_id'] ?? $store->module_id ?? config('module.current_module_id') ?? 1),
            'name' => $data['name'],
            'slug' => Str::slug($data['name']) . '-' . Str::lower(Str::random(5)),
            'image' => $image,
            'priority' => (int) ($data['priority'] ?? 0),
            'status' => array_key_exists('status', $data) ? (int) (bool) $data['status'] : 1,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Store category created.', 'storeCategory' => $storeCategory], 201);
        }

        return back()->with('success', 'Store category created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $storeCategory = StoreCategory::query()->findOrFail($id);
        $this->authorizeZone($storeCategory);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'priority' => ['nullable', 'integer', 'min:0', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('store-category', $request->file('image'), $storeCategory->image)
            : $storeCategory->image;

        $storeCategory->update([
            'name' => $data['name'],
            'store_id' => (int) ($data['store_id'] ?? $storeCategory->store_id),
            'module_id' => (int) ($data['module_id'] ?? $storeCategory->module_id),
            'priority' => array_key_exists('priority', $data) ? (int) $data['priority'] : $storeCategory->priority,
            'status' => array_key_exists('status', $data) ? (int) (bool) $data['status'] : $storeCategory->status,
            'image' => $image,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Store category updated.', 'storeCategory' => $storeCategory->fresh()]);
        }

        return back()->with('success', 'Store category updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $storeCategory = StoreCategory::query()->findOrFail($id);
        $this->authorizeZone($storeCategory);

        $data = $request->validate(['status' => ['nullable', 'boolean']]);
        $storeCategory->status = array_key_exists('status', $data)
            ? (int) (bool) $data['status']
            : ($storeCategory->status ? 0 : 1);
        $storeCategory->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $storeCategory->status]);
        }

        return back()->with('success', 'Store category status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $storeCategory = StoreCategory::query()->findOrFail($id);
        $this->authorizeZone($storeCategory);

        $storeCategory->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Store category deleted.']);
        }

        return back()->with('success', 'Store category deleted.');
    }

    private function authorizeZone(StoreCategory $storeCategory): void
    {
        $admin = Auth::guard('admin')->user();
        if (! $admin || $admin->zone_id === null) {
            return;
        }

        $storeZoneId = Store::withoutGlobalScopes()->whereKey($storeCategory->store_id)->value('zone_id');
        if ((int) $storeZoneId !== (int) $admin->zone_id) {
            abort(403, 'Cannot manage store category outside your assigned zone.');
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
