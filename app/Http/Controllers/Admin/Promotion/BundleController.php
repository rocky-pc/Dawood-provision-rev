<?php

namespace App\Http\Controllers\Admin\Promotion;

use App\Http\Controllers\Controller;
use App\Models\Bundle;
use App\Models\BundleItem;
use App\Models\Item;
use App\Models\Module;
use App\Models\Store;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class BundleController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $bundles = Bundle::query()
            ->whereNull('deleted_at')
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $bundleIds = $bundles->pluck('id')->all();
        $itemsByBundle = empty($bundleIds)
            ? collect()
            : BundleItem::query()->whereIn('bundle_id', $bundleIds)->get()->groupBy('bundle_id');

        $bundles->through(function (Bundle $bundle) use ($itemsByBundle) {
            $bundle->setAttribute('items', $itemsByBundle->get($bundle->id, collect())->values());

            return $bundle;
        });

        return Inertia::render('Marketing/Bundles', [
            'bundles' => $bundles,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'stores' => Store::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'items' => Item::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'price', 'store_id', 'module_id']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'discount_percentage' => ['required', 'numeric', 'min:0', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer', 'exists:items,id'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
            'items.*.variations' => ['nullable', 'array'],
            'items.*.add_on_ids' => ['nullable', 'array'],
            'items.*.add_on_qtys' => ['nullable', 'array'],
        ]);

        $store = Store::query()->findOrFail((int) $data['store_id']);
        $moduleId = (int) ($data['module_id'] ?? $store->module_id ?? config('module.current_module_id') ?: 1);

        $itemsMap = Item::query()
            ->whereIn('id', collect($data['items'])->pluck('item_id')->unique()->all())
            ->get()
            ->keyBy('id');

        foreach ($data['items'] as $line) {
            $item = $itemsMap->get((int) $line['item_id']);
            if (! $item || (int) $item->store_id !== $store->id) {
                return $this->errorResponse($request, 'All bundle items must belong to the selected store.', 422);
            }
        }

        $image = $request->hasFile('image') ? FileStorage::uploadImage('bundle', $request->file('image')) : null;

        $bundle = DB::transaction(function () use ($data, $store, $moduleId, $itemsMap, $image) {
            $basePrice = 0.0;
            foreach ($data['items'] as $line) {
                $item = $itemsMap->get((int) $line['item_id']);
                $qty = (int) ($line['quantity'] ?? 1);
                $unitPrice = array_key_exists('unit_price', $line) && $line['unit_price'] !== null
                    ? (float) $line['unit_price']
                    : (float) $item->price;
                $basePrice += $unitPrice * $qty;
            }

            $basePrice = round($basePrice, 2);
            $discountPct = (float) $data['discount_percentage'];
            $discountedPrice = round(max(0.0, $basePrice * (1 - ($discountPct / 100))), 2);

            $bundle = Bundle::query()->create([
                'store_id' => $store->id,
                'module_id' => $moduleId,
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'image' => $image,
                'slug' => Str::slug($data['name']).'-'.Str::lower(Str::random(4)),
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'base_price' => $basePrice,
                'discount_percentage' => $discountPct,
                'discounted_price' => $discountedPrice,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                'created_by' => 'admin',
            ]);

            foreach ($data['items'] as $line) {
                $item = $itemsMap->get((int) $line['item_id']);
                $qty = (int) ($line['quantity'] ?? 1);
                $unitPrice = array_key_exists('unit_price', $line) && $line['unit_price'] !== null
                    ? (float) $line['unit_price']
                    : (float) $item->price;

                BundleItem::query()->create([
                    'bundle_id' => $bundle->id,
                    'item_id' => $item->id,
                    'quantity' => $qty,
                    'item_name' => (string) $item->name,
                    'item_image' => $item->image,
                    'unit_price' => $unitPrice,
                    'item_price' => (float) $item->price,
                    'variations' => $line['variations'] ?? [],
                    'add_on_ids' => $line['add_on_ids'] ?? [],
                    'add_on_qtys' => $line['add_on_qtys'] ?? [],
                ]);
            }

            return $bundle;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Bundle created successfully.',
                'bundle' => $bundle,
                'items' => BundleItem::query()->where('bundle_id', $bundle->id)->get(),
            ], 201);
        }

        return back()->with('success', 'Bundle created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $bundle = Bundle::query()->findOrFail($id);

        $data = $request->validate([
            'store_id' => ['nullable', 'integer', 'exists:stores,id'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'name' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'discount_percentage' => ['required', 'numeric', 'min:0', 'max:100'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
            'items' => ['nullable', 'array', 'min:1'],
            'items.*.item_id' => ['required_with:items', 'integer', 'exists:items,id'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1'],
            'items.*.unit_price' => ['nullable', 'numeric', 'min:0'],
        ]);

        $storeId = (int) ($data['store_id'] ?? $bundle->store_id);
        $itemsMap = ! empty($data['items'])
            ? Item::query()->whereIn('id', collect($data['items'])->pluck('item_id')->unique()->all())->get()->keyBy('id')
            : collect();

        if (! empty($data['items'])) {
            foreach ($data['items'] as $line) {
                $item = $itemsMap->get((int) $line['item_id']);
                if (! $item || (int) $item->store_id !== $storeId) {
                    return $this->errorResponse($request, 'All bundle items must belong to the selected store.', 422);
                }
            }
        }

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('bundle', $request->file('image'), $bundle->image)
            : $bundle->image;

        DB::transaction(function () use ($bundle, $data, $storeId, $itemsMap, $image): void {
            $basePrice = (float) $bundle->base_price;

            if (! empty($data['items'])) {
                BundleItem::query()->where('bundle_id', $bundle->id)->delete();
                $basePrice = 0.0;

                foreach ($data['items'] as $line) {
                    $item = $itemsMap->get((int) $line['item_id']);
                    $qty = (int) ($line['quantity'] ?? 1);
                    $unitPrice = array_key_exists('unit_price', $line) && $line['unit_price'] !== null
                        ? (float) $line['unit_price']
                        : (float) $item->price;
                    $basePrice += $unitPrice * $qty;

                    BundleItem::query()->create([
                        'bundle_id' => $bundle->id,
                        'item_id' => $item->id,
                        'quantity' => $qty,
                        'item_name' => (string) $item->name,
                        'item_image' => $item->image,
                        'unit_price' => $unitPrice,
                        'item_price' => (float) $item->price,
                    ]);
                }
                $basePrice = round($basePrice, 2);
            }

            $discountPct = (float) $data['discount_percentage'];
            $discountedPrice = round(max(0.0, $basePrice * (1 - ($discountPct / 100))), 2);

            $bundle->update([
                'store_id' => $storeId,
                'module_id' => (int) ($data['module_id'] ?? $bundle->module_id),
                'name' => $data['name'],
                'description' => $data['description'] ?? $bundle->description,
                'image' => $image,
                'start_date' => $data['start_date'],
                'end_date' => $data['end_date'],
                'base_price' => $basePrice,
                'discount_percentage' => $discountPct,
                'discounted_price' => $discountedPrice,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $bundle->status,
            ]);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Bundle updated successfully.',
                'bundle' => $bundle->fresh(),
            ]);
        }

        return back()->with('success', 'Bundle updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $bundle = Bundle::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $bundle->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $bundle->status;
        $bundle->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $bundle->status]);
        }

        return back()->with('success', 'Bundle status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $bundle = Bundle::query()->findOrFail($id);

        DB::transaction(function () use ($bundle): void {
            BundleItem::query()->where('bundle_id', $bundle->id)->delete();
            $bundle->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Bundle deleted.']);
        }

        return back()->with('success', 'Bundle deleted.');
    }

    private function errorResponse(Request $request, string $message, int $status): RedirectResponse|JsonResponse
    {
        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => $message], $status);
        }

        return back()->withErrors(['error' => $message]);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
