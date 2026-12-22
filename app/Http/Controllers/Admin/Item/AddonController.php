<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\AddOn;
use App\Models\AddonCategory;
use App\Models\Store;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class AddonController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : null;
        $categoryId = $request->query('addon_category_id') ? (int) $request->query('addon_category_id') : null;
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $addons = AddOn::query()
            ->when($storeId, fn ($q) => $q->where('store_id', $storeId))
            ->when($categoryId, fn ($q) => $q->where('addon_category_id', $categoryId))
            ->when($scopedZoneId, function ($q) use ($scopedZoneId) {
                $q->whereExists(function ($sub) use ($scopedZoneId) {
                    $sub->selectRaw('1')
                        ->from('stores')
                        ->whereColumn('stores.id', 'add_ons.store_id')
                        ->where('stores.zone_id', $scopedZoneId);
                });
            })
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $storesMap = Store::withoutGlobalScopes()
            ->whereIn('id', $addons->getCollection()->pluck('store_id')->filter()->unique())
            ->pluck('name', 'id');

        $addonCategories = AddonCategory::query()
            ->orderBy('name')
            ->get(['id', 'name', 'module_id', 'status', 'slug']);

        $categoryMap = $addonCategories->pluck('name', 'id');

        $addons->through(function (AddOn $addon) use ($storesMap, $categoryMap) {
            $addon->setAttribute('store_name', $storesMap->get($addon->store_id));
            $addon->setAttribute('addon_category_name', $categoryMap->get($addon->addon_category_id));

            return $addon;
        });

        $stores = Store::withoutGlobalScopes()
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderBy('name')
            ->get(['id', 'name', 'module_id']);

        return Inertia::render('Catalog/Addons', [
            'addons' => $addons,
            'addonCategories' => $addonCategories,
            'stores' => $stores,
            'filters' => [
                'search' => $search,
                'store_id' => $storeId,
                'addon_category_id' => $categoryId,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'price' => ['required', 'numeric', 'min:0'],
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'addon_category_id' => ['nullable', 'integer', 'exists:addon_categories,id'],
            'status' => ['nullable', 'boolean'],
        ]);

        $store = Store::withoutGlobalScopes()->findOrFail($data['store_id']);
        $admin = Auth::guard('admin')->user();
        if ($admin?->zone_id !== null && (int) $store->zone_id !== (int) $admin->zone_id) {
            abort(403, 'Cannot create addon for a store outside your assigned zone.');
        }

        $addon = AddOn::query()->create([
            'name' => $data['name'],
            'price' => (float) $data['price'],
            'store_id' => $store->id,
            'addon_category_id' => $data['addon_category_id'] ?? null,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Addon created.', 'addon' => $addon], 201);
        }

        return back()->with('success', 'Addon created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $addon = AddOn::query()->findOrFail($id);
        $this->authorizeZone($addon);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:191'],
            'price' => ['required', 'numeric', 'min:0'],
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'addon_category_id' => ['nullable', 'integer', 'exists:addon_categories,id'],
            'status' => ['nullable', 'boolean'],
        ]);

        $addon->update([
            'name' => $data['name'],
            'price' => (float) $data['price'],
            'store_id' => (int) ($data['store_id'] ?? $addon->store_id),
            'addon_category_id' => array_key_exists('addon_category_id', $data) ? $data['addon_category_id'] : $addon->addon_category_id,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $addon->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Addon updated.', 'addon' => $addon->fresh()]);
        }

        return back()->with('success', 'Addon updated.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $addon = AddOn::query()->findOrFail($id);
        $this->authorizeZone($addon);

        $data = $request->validate(['status' => ['nullable', 'boolean']]);
        $addon->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $addon->status;
        $addon->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $addon->status]);
        }

        return back()->with('success', 'Addon status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $addon = AddOn::query()->findOrFail($id);
        $this->authorizeZone($addon);

        $addon->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Addon deleted.']);
        }

        return back()->with('success', 'Addon deleted.');
    }

    public function export(Request $request, string $type)
    {
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $addons = AddOn::query()
            ->when($scopedZoneId, function ($q) use ($scopedZoneId) {
                $q->whereExists(function ($sub) use ($scopedZoneId) {
                    $sub->selectRaw('1')
                        ->from('stores')
                        ->whereColumn('stores.id', 'add_ons.store_id')
                        ->where('stores.zone_id', $scopedZoneId);
                });
            })
            ->orderBy('id')
            ->get();

        $storesMap = Store::withoutGlobalScopes()->whereIn('id', $addons->pluck('store_id')->unique())->pluck('name', 'id');
        $catMap = AddonCategory::query()->whereIn('id', $addons->pluck('addon_category_id')->filter()->unique())->pluck('name', 'id');

        $rows = $addons->map(fn (AddOn $a) => [
            'ID' => $a->id,
            'Name' => $a->name,
            'Price' => $a->price,
            'Store' => $storesMap->get($a->store_id, ''),
            'Category' => $catMap->get($a->addon_category_id, ''),
            'Status' => $a->status ? 'Active' : 'Inactive',
        ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("addons.{$ext}");
    }

    private function authorizeZone(AddOn $addon): void
    {
        $admin = Auth::guard('admin')->user();
        if (! $admin || $admin->zone_id === null) {
            return;
        }

        $storeZoneId = Store::withoutGlobalScopes()->whereKey($addon->store_id)->value('zone_id');
        if ((int) $storeZoneId !== (int) $admin->zone_id) {
            abort(403, 'Cannot manage addon outside your assigned zone.');
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
