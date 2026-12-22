<?php

namespace App\Services\Item;

use App\Models\Admin;
use App\Models\Category;
use App\Models\CommonCondition;
use App\Models\GenericName;
use App\Models\Item;
use App\Models\ItemGenericName;
use App\Models\ItemSeoData;
use App\Models\MedicineForm;
use App\Models\PharmacyItemDetails;
use App\Models\PharmacyStoreItem;
use App\Models\Store;
use App\Models\StoreCategory;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PharmacyItemService
{
    /**
     * Check whether a master pharmacy item is sold in stores outside the zone-scoped admin's zone.
     */
    public function soldOutsideZone(Item|int $item, ?Admin $admin = null): bool
    {
        $admin ??= Auth::guard('admin')->user();

        if (! $admin || $admin->zone_id === null) {
            return false;
        }

        $itemId = $item instanceof Item ? $item->id : (int) $item;

        return PharmacyStoreItem::query()
            ->where('item_id', $itemId)
            ->whereExists(function ($query) use ($admin) {
                $query->selectRaw('1')
                    ->from('stores')
                    ->whereColumn('stores.id', 'pharmacy_store_items.store_id')
                    ->where('stores.zone_id', '!=', (int) $admin->zone_id);
            })
            ->exists();
    }

    public function listMasterItems(int $moduleId, array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $categoryId = ! empty($filters['category_id']) ? (int) $filters['category_id'] : null;
        $status = $filters['status'] ?? null;

        $paginator = Item::query()
            ->whereNull('store_id')
            ->where('module_id', $moduleId)
            ->where('is_approved', true)
            ->with(['category:id,name,parent_id', 'unit:id,unit', 'pharmacyItemDetails'])
            ->when($categoryId, fn ($q) => $q->where(fn ($sub) => $sub->where('top_category_id', $categoryId)->orWhere('category_id', $categoryId)))
            ->when($status !== null && $status !== '' && in_array((string) $status, ['0', '1'], true), fn ($q) => $q->where('status', (bool) ((int) $status)))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('name', 'like', "%{$search}%")
                        ->orWhere('short_description', 'like', "%{$search}%");
                });
            })
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $this->enrichMasterCollection($paginator->getCollection());

        return $paginator;
    }

    public function listRequests(int $moduleId, array $filters = [], ?int $scopedZoneId = null, int $perPage = 20): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $approval = ($filters['approval'] ?? 'pending') === 'rejected' ? 'rejected' : 'pending';

        $paginator = Item::query()
            ->whereNull('store_id')
            ->where('module_id', $moduleId)
            ->where('is_approved', false)
            ->whereHas('pharmacyItemDetails', fn ($q) => $q->where('is_rejected', $approval === 'rejected'))
            ->with(['category:id,name', 'unit:id,unit', 'pharmacyItemDetails'])
            ->when($scopedZoneId, function ($q) use ($scopedZoneId) {
                $q->whereExists(function ($sub) use ($scopedZoneId) {
                    $sub->selectRaw('1')
                        ->from('pharmacy_store_items')
                        ->join('stores', 'stores.id', '=', 'pharmacy_store_items.store_id')
                        ->whereColumn('pharmacy_store_items.item_id', 'items.id')
                        ->where('stores.zone_id', $scopedZoneId);
                });
            })
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $this->enrichMasterCollection($paginator->getCollection());

        return $paginator;
    }

    public function createMasterItem(int $moduleId, array $data): Item
    {
        return DB::transaction(function () use ($moduleId, $data): Item {
            $topCategoryId = (int) $data['category_id'];
            $categoryId = (int) (! empty($data['sub_category_id']) ? $data['sub_category_id'] : $topCategoryId);

            $item = Item::query()->create([
                'name' => $data['name'],
                'short_description' => $data['short_description'] ?? null,
                'description' => $data['description'] ?? null,
                'image' => $data['image'] ?? null,
                'images' => $data['images'] ?? [],
                'category_id' => $categoryId,
                'top_category_id' => $topCategoryId,
                'category_ids' => json_encode(array_values(array_filter([
                    ['id' => $topCategoryId, 'position' => 1],
                    ! empty($data['sub_category_id']) ? ['id' => (int) $data['sub_category_id'], 'position' => 2] : null,
                ]))),
                'unit_id' => $data['unit_id'] ?? null,
                'price' => (float) ($data['price'] ?? 0),
                'tax' => (float) ($data['tax'] ?? 0),
                'tax_type' => $data['tax_type'] ?? 'percent',
                'discount' => 0,
                'discount_type' => 'percent',
                'stock' => 0,
                'store_id' => null,
                'module_id' => $moduleId,
                'attributes' => json_encode($data['attribute_ids'] ?? []),
                'choice_options' => json_encode($data['choice_options'] ?? []),
                'variations' => json_encode($data['variations'] ?? []),
                'food_variations' => json_encode([]),
                'add_ons' => json_encode([]),
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                'is_approved' => array_key_exists('is_approved', $data) ? (bool) $data['is_approved'] : true,
            ]);

            $item->slug = Str::slug($item->name) . '-' . $item->id;
            $item->save();

            $this->syncMasterRelations($item, $data);

            return $item->fresh(['pharmacyItemDetails', 'category', 'unit']);
        });
    }

    public function updateMasterItem(Item $item, array $data): Item
    {
        return DB::transaction(function () use ($item, $data): Item {
            $topCategoryId = (int) ($data['category_id'] ?? $item->top_category_id ?? $item->category_id);
            $categoryId = (int) ($data['sub_category_id'] ?? $data['category_id'] ?? $item->category_id);

            $item->update([
                'name' => $data['name'] ?? $item->name,
                'short_description' => array_key_exists('short_description', $data) ? $data['short_description'] : $item->short_description,
                'description' => array_key_exists('description', $data) ? $data['description'] : $item->description,
                'image' => $data['image'] ?? $item->image,
                'images' => $data['images'] ?? $item->images,
                'category_id' => $categoryId,
                'top_category_id' => $topCategoryId,
                'category_ids' => json_encode(array_values(array_filter([
                    ['id' => $topCategoryId, 'position' => 1],
                    ! empty($data['sub_category_id']) ? ['id' => (int) $data['sub_category_id'], 'position' => 2] : null,
                ]))),
                'unit_id' => array_key_exists('unit_id', $data) ? $data['unit_id'] : $item->unit_id,
                'price' => array_key_exists('price', $data) ? (float) $data['price'] : $item->price,
                'attributes' => array_key_exists('attribute_ids', $data) ? json_encode($data['attribute_ids']) : $item->attributes,
                'choice_options' => array_key_exists('choice_options', $data) ? json_encode($data['choice_options']) : $item->choice_options,
                'variations' => array_key_exists('variations', $data) ? json_encode($data['variations']) : $item->variations,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $item->status,
            ]);

            $this->syncMasterRelations($item, $data);

            return $item->fresh(['pharmacyItemDetails', 'category', 'unit']);
        });
    }

    public function approve(int $moduleId, int $itemId): ?Item
    {
        $item = Item::query()
            ->whereNull('store_id')
            ->where('module_id', $moduleId)
            ->where('is_approved', false)
            ->find($itemId);

        if (! $item) {
            return null;
        }

        DB::transaction(function () use ($item): void {
            $item->update(['is_approved' => true]);
            PharmacyItemDetails::query()->updateOrCreate(
                ['item_id' => $item->id],
                ['is_rejected' => false, 'note' => null]
            );
        });

        return $item->fresh(['pharmacyItemDetails']);
    }

    public function deny(int $moduleId, int $itemId, ?string $note = null): ?Item
    {
        $item = Item::query()
            ->whereNull('store_id')
            ->where('module_id', $moduleId)
            ->where('is_approved', false)
            ->find($itemId);

        if (! $item) {
            return null;
        }

        DB::transaction(function () use ($item, $note): void {
            $item->update(['is_approved' => false]);
            PharmacyItemDetails::query()->updateOrCreate(
                ['item_id' => $item->id],
                ['is_rejected' => true, 'note' => $note]
            );
        });

        return $item->fresh(['pharmacyItemDetails']);
    }

    public function listStoreItems(int $moduleId, array $filters = [], ?int $scopedZoneId = null, int $perPage = 20): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $storeId = ! empty($filters['store_id']) ? (int) $filters['store_id'] : null;
        $itemId = ! empty($filters['item_id']) ? (int) $filters['item_id'] : null;
        $zoneId = $scopedZoneId ?: (! empty($filters['zone_id']) ? (int) $filters['zone_id'] : null);

        $paginator = PharmacyStoreItem::query()
            ->join('items', 'items.id', '=', 'pharmacy_store_items.item_id')
            ->join('stores', 'stores.id', '=', 'pharmacy_store_items.store_id')
            ->where('items.module_id', $moduleId)
            ->whereNull('items.store_id')
            ->when($zoneId, fn ($q, $z) => $q->where('stores.zone_id', $z))
            ->when($storeId, fn ($q, $s) => $q->where('pharmacy_store_items.store_id', $s))
            ->when($itemId, fn ($q, $i) => $q->where('pharmacy_store_items.item_id', $i))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('items.name', 'like', "%{$search}%")
                        ->orWhere('stores.name', 'like', "%{$search}%");
                });
            })
            ->select([
                'pharmacy_store_items.*',
                'items.name as item_name',
                'items.image as item_image',
                'stores.name as store_name',
                'stores.zone_id as store_zone_id',
            ])
            ->orderByDesc('pharmacy_store_items.id')
            ->paginate($perPage)
            ->withQueryString();

        $storeCategories = StoreCategory::query()
            ->whereIn('id', $paginator->getCollection()->pluck('store_category_id')->filter()->unique())
            ->pluck('name', 'id');

        $paginator->through(function (PharmacyStoreItem $row) use ($storeCategories) {
            $row->setAttribute('store_category_name', $storeCategories->get($row->store_category_id));

            return $row;
        });

        return $paginator;
    }

    public function saveStoreItem(int $moduleId, array $data, ?int $scopedZoneId = null): PharmacyStoreItem
    {
        $item = Item::query()
            ->whereNull('store_id')
            ->where('module_id', $moduleId)
            ->where('is_approved', true)
            ->find($data['item_id']);

        if (! $item) {
            throw ValidationException::withMessages([
                'item_id' => ['Selected master medicine must be an approved pharmacy catalog item.'],
            ]);
        }

        $store = Store::withoutGlobalScopes()
            ->where('module_id', $moduleId)
            ->find($data['store_id']);

        if (! $store) {
            throw ValidationException::withMessages([
                'store_id' => ['Selected pharmacy store does not belong to this module.'],
            ]);
        }

        if ($scopedZoneId !== null && (int) $store->zone_id !== $scopedZoneId) {
            abort(403, 'You cannot manage pharmacy listings outside your assigned zone.');
        }

        $variations = $data['variations'] ?? [];
        if (is_string($variations)) {
            $variations = json_decode($variations, true) ?: [];
        }

        return PharmacyStoreItem::query()->updateOrCreate(
            [
                'item_id' => $item->id,
                'store_id' => $store->id,
            ],
            [
                'store_category_id' => $data['store_category_id'] ?? null,
                'price' => (float) $data['price'],
                'discount' => (float) ($data['discount'] ?? 0),
                'discount_type' => $data['discount_type'] ?? 'percent',
                'stock' => max(0, (int) ($data['stock'] ?? 0)),
                'maximum_cart_quantity' => $data['maximum_cart_quantity'] ?? null,
                'variations' => $variations,
                'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
                'recommended' => (bool) ($data['recommended'] ?? false),
            ]
        );
    }

    public function listLowStock(int $moduleId, array $filters = [], ?int $scopedZoneId = null, int $perPage = 20): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $storeId = ! empty($filters['store_id']) ? (int) $filters['store_id'] : null;
        $zoneId = $scopedZoneId ?: (! empty($filters['zone_id']) ? (int) $filters['zone_id'] : null);
        $maxStock = isset($filters['max_stock']) && is_numeric($filters['max_stock']) ? (int) $filters['max_stock'] : null;

        return PharmacyStoreItem::query()
            ->join('items', 'items.id', '=', 'pharmacy_store_items.item_id')
            ->join('stores', 'stores.id', '=', 'pharmacy_store_items.store_id')
            ->where('items.module_id', $moduleId)
            ->whereNull('items.store_id')
            ->when($zoneId, fn ($q, $z) => $q->where('stores.zone_id', $z))
            ->when($storeId, fn ($q, $s) => $q->where('pharmacy_store_items.store_id', $s))
            ->when($maxStock !== null, fn ($q) => $q->where('pharmacy_store_items.stock', '<=', $maxStock))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('items.name', 'like', "%{$search}%")
                        ->orWhere('stores.name', 'like', "%{$search}%");
                });
            })
            ->select([
                'pharmacy_store_items.*',
                'items.name as item_name',
                'stores.name as store_name',
                'stores.zone_id as store_zone_id',
            ])
            ->orderBy('pharmacy_store_items.stock')
            ->orderByDesc('pharmacy_store_items.id')
            ->paginate($perPage)
            ->withQueryString();
    }

    public function updateStoreStock(int $moduleId, int $storeItemId, int $stock, array $variationStock = [], ?int $scopedZoneId = null): PharmacyStoreItem
    {
        $storeItem = PharmacyStoreItem::query()
            ->join('items', 'items.id', '=', 'pharmacy_store_items.item_id')
            ->join('stores', 'stores.id', '=', 'pharmacy_store_items.store_id')
            ->where('items.module_id', $moduleId)
            ->where('pharmacy_store_items.id', $storeItemId)
            ->select(['pharmacy_store_items.*', 'stores.zone_id as store_zone_id'])
            ->firstOrFail();

        if ($scopedZoneId !== null && (int) $storeItem->store_zone_id !== $scopedZoneId) {
            abort(403, 'You cannot update stock for a store outside your zone.');
        }

        $variations = is_array($storeItem->variations) ? $storeItem->variations : [];
        if ($variationStock !== []) {
            foreach ($variations as $idx => $variation) {
                $type = (string) ($variation['type'] ?? '');
                if ($type !== '' && array_key_exists($type, $variationStock)) {
                    $variations[$idx]['stock'] = max(0, (int) $variationStock[$type]);
                }
            }
        }

        $storeItem->stock = max(0, $stock);
        $storeItem->variations = $variations;
        $storeItem->save();

        return $storeItem->fresh();
    }

    public function searchAlternatives(int $moduleId, string $search = '', ?int $exceptId = null): Collection
    {
        return Item::query()
            ->whereNull('store_id')
            ->where('module_id', $moduleId)
            ->where('is_approved', true)
            ->where('status', true)
            ->when($exceptId, fn ($q, $id) => $q->whereKeyNot($id))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->limit(15)
            ->get(['id', 'name', 'short_description', 'image', 'price']);
    }

    private function syncMasterRelations(Item $item, array $data): void
    {
        PharmacyItemDetails::query()->updateOrCreate(
            ['item_id' => $item->id],
            [
                'strength' => $data['strength'] ?? null,
                'common_condition_id' => $data['common_condition_id'] ?? $data['condition_id'] ?? null,
                'medicine_form_id' => $data['medicine_form_id'] ?? null,
                'manufacturer' => $data['manufacturer'] ?? null,
                'unit_value' => $data['unit_value'] ?? null,
                'is_basic' => (bool) ($data['is_basic'] ?? false),
                'is_prescription_required' => (bool) ($data['is_prescription_required'] ?? false),
            ]
        );

        if (array_key_exists('generic_name', $data)) {
            $generic = trim((string) $data['generic_name']);
            ItemGenericName::query()->where('item_id', $item->id)->delete();
            if ($generic !== '') {
                $genericModel = GenericName::query()->firstOrCreate(['generic_name' => $generic]);
                ItemGenericName::query()->create([
                    'item_id' => $item->id,
                    'generic_name_id' => $genericModel->id,
                ]);
            }
        }

        if (array_key_exists('alternative_ids', $data) && is_array($data['alternative_ids'])) {
            DB::table('item_alternatives')->where('item_id', $item->id)->delete();
            $rows = [];
            foreach (array_unique(array_map('intval', $data['alternative_ids'])) as $altId) {
                if ($altId > 0 && $altId !== $item->id) {
                    $rows[] = [
                        'item_id' => $item->id,
                        'alternative_item_id' => $altId,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ];
                }
            }
            if ($rows !== []) {
                DB::table('item_alternatives')->insert($rows);
            }
        }

        if (array_key_exists('meta_title', $data) || array_key_exists('meta_description', $data)) {
            ItemSeoData::query()->updateOrCreate(
                ['item_id' => $item->id],
                [
                    'title' => $data['meta_title'] ?? null,
                    'description' => $data['meta_description'] ?? null,
                ]
            );
        }
    }

    private function enrichMasterCollection($items): void
    {
        $itemIds = $items->pluck('id')->all();
        if ($itemIds === []) {
            return;
        }

        $storeCounts = PharmacyStoreItem::query()
            ->whereIn('item_id', $itemIds)
            ->selectRaw('item_id, COUNT(*) as cnt')
            ->groupBy('item_id')
            ->pluck('cnt', 'item_id');

        $generics = ItemGenericName::query()
            ->join('generic_names', 'generic_names.id', '=', 'item_generic_names.generic_name_id')
            ->whereIn('item_generic_names.item_id', $itemIds)
            ->get(['item_generic_names.item_id', 'generic_names.generic_name'])
            ->groupBy('item_id');

        $conditionIds = $items->map(fn (Item $i) => $i->pharmacyItemDetails?->common_condition_id)->filter()->unique()->values();
        $conditions = $conditionIds->isNotEmpty()
            ? CommonCondition::query()->whereIn('id', $conditionIds)->pluck('name', 'id')
            : collect();

        $formIds = $items->map(fn (Item $i) => $i->pharmacyItemDetails?->medicine_form_id)->filter()->unique()->values();
        $forms = $formIds->isNotEmpty()
            ? MedicineForm::query()->whereIn('id', $formIds)->pluck('name', 'id')
            : collect();

        $requesters = PharmacyStoreItem::query()
            ->join('stores', 'stores.id', '=', 'pharmacy_store_items.store_id')
            ->whereIn('pharmacy_store_items.item_id', $itemIds)
            ->get(['pharmacy_store_items.item_id', 'stores.id as store_id', 'stores.name as store_name', 'stores.zone_id'])
            ->groupBy('item_id');

        foreach ($items as $item) {
            $item->setAttribute('pharmacy_store_items_count', (int) ($storeCounts[$item->id] ?? 0));
            $item->setAttribute('generic_names', ($generics[$item->id] ?? collect())->pluck('generic_name')->values()->all());
            $item->setAttribute('condition_name', $conditions->get($item->pharmacyItemDetails?->common_condition_id));
            $item->setAttribute('medicine_form_name', $forms->get($item->pharmacyItemDetails?->medicine_form_id));
            $item->setAttribute('requester_store', ($requesters[$item->id] ?? collect())->first());
        }
    }
}
