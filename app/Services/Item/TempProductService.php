<?php

namespace App\Services\Item;

use App\Models\Category;
use App\Models\EcommerceItemDetails;
use App\Models\Item;
use App\Models\ItemGenericName;
use App\Models\ItemSeoData;
use App\Models\PharmacyItemDetails;
use App\Models\Store;
use App\Models\TempProduct;
use App\Models\Translation;
use App\Models\Unit;
use App\Support\FileStorage;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Modules\TaxModule\Models\Taxable;

class TempProductService
{
    public function approvalList(int $moduleId, array $filters = [], ?int $scopedZoneId = null, int $perPage = 20): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $status = (string) ($filters['status'] ?? 'pending');
        $storeId = ! empty($filters['store_id']) ? (int) $filters['store_id'] : null;

        $paginator = TempProduct::query()
            ->where('module_id', $moduleId)
            ->when($status === 'pending', fn ($q) => $q->where('is_rejected', false))
            ->when($status === 'rejected', fn ($q) => $q->where('is_rejected', true))
            ->when($storeId, fn ($q, $id) => $q->where('store_id', $id))
            ->when($scopedZoneId, function ($q) use ($scopedZoneId) {
                $q->whereExists(function ($sub) use ($scopedZoneId) {
                    $sub->selectRaw('1')
                        ->from('stores')
                        ->whereColumn('stores.id', 'temp_products.store_id')
                        ->where('stores.zone_id', $scopedZoneId);
                });
            })
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $storeMap = Store::withoutGlobalScopes()
            ->whereIn('id', $paginator->getCollection()->pluck('store_id')->filter()->unique())
            ->get(['id', 'name', 'zone_id'])
            ->keyBy('id');

        $categoryMap = Category::query()
            ->whereIn('id', $paginator->getCollection()->pluck('category_id')->filter()->unique())
            ->pluck('name', 'id');

        $paginator->through(function (TempProduct $temp) use ($storeMap, $categoryMap) {
            $store = $storeMap->get($temp->store_id);
            $temp->setAttribute('store_name', $store?->name);
            $temp->setAttribute('zone_id', $store?->zone_id);
            $temp->setAttribute('category_name', $categoryMap->get($temp->category_id));
            $temp->setAttribute('is_update', (bool) ($temp->item_id && Item::query()->whereKey($temp->item_id)->where('is_approved', true)->exists()));

            return $temp;
        });

        return $paginator;
    }

    /**
     * Build a structured side-by-side diff between a staged TempProduct and its live Item.
     */
    public function diffForReview(int $tempId): array
    {
        $temp = TempProduct::query()->findOrFail($tempId);
        $liveItem = $temp->item_id
            ? Item::query()->with(['category', 'unit', 'tags'])->whereKey($temp->item_id)->first()
            : null;

        $store = Store::withoutGlobalScopes()->find($temp->store_id, ['id', 'name', 'zone_id']);
        $tempCategory = $temp->category_id ? Category::query()->find($temp->category_id, ['id', 'name']) : null;
        $tempUnit = $temp->unit_id ? Unit::query()->find($temp->unit_id, ['id', 'unit']) : null;

        $changes = [];

        if ($liveItem) {
            $candidates = [
                ['field' => 'name', 'label' => 'Name', 'from' => (string) $liveItem->name, 'to' => (string) $temp->name],
                ['field' => 'description', 'label' => 'Description', 'from' => trim(strip_tags((string) $liveItem->description)), 'to' => trim(strip_tags((string) $temp->description))],
                ['field' => 'price', 'label' => 'Unit Price', 'from' => number_format((float) $liveItem->price, 2, '.', ''), 'to' => number_format((float) $temp->price, 2, '.', '')],
                ['field' => 'discount', 'label' => 'Discount', 'from' => number_format((float) $liveItem->discount, 2, '.', '') . ' (' . $liveItem->discount_type . ')', 'to' => number_format((float) $temp->discount, 2, '.', '') . ' (' . $temp->discount_type . ')'],
                ['field' => 'stock', 'label' => 'Stock', 'from' => (string) ($liveItem->stock ?? 0), 'to' => (string) ($temp->stock ?? 0)],
                ['field' => 'category_id', 'label' => 'Category', 'from' => (string) ($liveItem->category?->name ?? $liveItem->category_id), 'to' => (string) ($tempCategory?->name ?? $temp->category_id)],
                ['field' => 'unit_id', 'label' => 'Unit', 'from' => (string) ($liveItem->unit?->unit ?? ''), 'to' => (string) ($tempUnit?->unit ?? '')],
                ['field' => 'veg', 'label' => 'Veg', 'from' => $liveItem->veg ? 'Yes' : 'No', 'to' => $temp->veg ? 'Yes' : 'No'],
                ['field' => 'organic', 'label' => 'Organic', 'from' => $liveItem->organic ? 'Yes' : 'No', 'to' => $temp->organic ? 'Yes' : 'No'],
                ['field' => 'is_halal', 'label' => 'Halal', 'from' => $liveItem->is_halal ? 'Yes' : 'No', 'to' => $temp->is_halal ? 'Yes' : 'No'],
                ['field' => 'maximum_cart_quantity', 'label' => 'Max Cart Qty', 'from' => (string) ($liveItem->maximum_cart_quantity ?? ''), 'to' => (string) ($temp->maximum_cart_quantity ?? '')],
                ['field' => 'variations', 'label' => 'Variations', 'from' => $this->normalizeJson((string) $liveItem->variations), 'to' => $this->normalizeJson((string) $temp->variations)],
                ['field' => 'food_variations', 'label' => 'Food Variations', 'from' => $this->normalizeJson((string) $liveItem->food_variations), 'to' => $this->normalizeJson((string) $temp->food_variations)],
                ['field' => 'image', 'label' => 'Main Image', 'from' => (string) ($liveItem->image ?? ''), 'to' => (string) ($temp->image ?? '')],
            ];

            foreach ($candidates as $row) {
                if ($row['from'] !== $row['to']) {
                    $changes[] = $row;
                }
            }
        }

        return [
            'tempProduct' => $temp,
            'liveItem' => $liveItem,
            'store' => $store,
            'isUpdate' => (bool) ($liveItem && $liveItem->is_approved),
            'changes' => $changes,
        ];
    }

    /**
     * Promote a staged TempProduct into the live items table and sync all side tables.
     */
    public function approve(int $tempId): Item
    {
        return DB::transaction(function () use ($tempId): Item {
            $temp = TempProduct::query()->findOrFail($tempId);

            $item = $temp->item_id
                ? (Item::query()->find($temp->item_id) ?? new Item())
                : new Item();

            $oldImage = $item->exists ? $item->image : null;
            $oldImages = $item->exists ? (is_array($item->images) ? $item->images : []) : [];
            $oldVideo = $item->exists ? $item->video : null;

            $storeZoneId = Store::withoutGlobalScopes()->whereKey($temp->store_id)->value('zone_id');
            $topCategoryId = $this->resolveTopCategoryId((int) $temp->category_id, (string) $temp->category_ids);

            $decodedImages = is_array($temp->images)
                ? $temp->images
                : (json_decode((string) $temp->images, true) ?: []);

            $item->forceFill([
                'name' => $temp->name,
                'description' => $temp->description,
                'image' => $temp->image,
                'video' => $temp->video,
                'video_link' => $temp->video_link,
                'images' => $decodedImages,
                'store_id' => $temp->store_id,
                'module_id' => $temp->module_id,
                'unit_id' => $temp->unit_id,
                'category_id' => $temp->category_id,
                'category_ids' => $temp->category_ids,
                'store_category_id' => $temp->store_category_id,
                'top_category_id' => $topCategoryId,
                'zone_id' => $storeZoneId,
                'choice_options' => $temp->choice_options ?: json_encode([]),
                'food_variations' => $temp->food_variations ?: json_encode([]),
                'variations' => $temp->variations ?: json_encode([]),
                'add_ons' => $temp->add_ons ?: json_encode([]),
                'attributes' => $temp->attributes ?: json_encode([]),
                'price' => (float) $temp->price,
                'tax' => (float) ($temp->tax ?? 0),
                'tax_type' => $temp->tax_type ?: 'percent',
                'discount' => (float) ($temp->discount ?? 0),
                'discount_type' => $temp->discount_type ?: 'percent',
                'available_time_starts' => $temp->available_time_starts,
                'available_time_ends' => $temp->available_time_ends,
                'maximum_cart_quantity' => $temp->maximum_cart_quantity,
                'veg' => (bool) $temp->veg,
                'organic' => (bool) $temp->organic,
                'is_halal' => (bool) $temp->is_halal,
                'stock' => (int) ($temp->stock ?? 0),
                'status' => (bool) $temp->status,
                'is_approved' => true,
            ]);
            $item->save();

            if (! $item->slug) {
                $item->slug = Str::slug((string) $item->name) . '-' . $item->id;
                $item->save();
            }

            $item->tags()->sync($this->decodeIds($temp->tag_ids));
            $item->nutritions()->sync($this->decodeIds($temp->nutrition_ids));
            $item->allergies()->sync($this->decodeIds($temp->allergy_ids));

            $genericIds = $this->decodeIds($temp->generic_ids);
            ItemGenericName::query()->where('item_id', $item->id)->delete();
            foreach ($genericIds as $genericId) {
                ItemGenericName::query()->create([
                    'item_id' => $item->id,
                    'generic_name_id' => $genericId,
                ]);
            }

            $moduleType = $item->module?->module_type;
            if ($moduleType === 'pharmacy') {
                PharmacyItemDetails::query()->where('item_id', $item->id)->delete();
                $tempDetails = PharmacyItemDetails::query()->where('temp_product_id', $temp->id)->first();
                if ($tempDetails) {
                    $tempDetails->update(['item_id' => $item->id, 'temp_product_id' => null]);
                } else {
                    PharmacyItemDetails::query()->create([
                        'item_id' => $item->id,
                        'common_condition_id' => $temp->common_condition_id,
                        'is_basic' => (bool) $temp->basic,
                        'is_prescription_required' => (bool) $temp->is_prescription_required,
                    ]);
                }
            }

            if (in_array($moduleType, ['ecommerce', 'grocery'], true)) {
                $tempEcom = EcommerceItemDetails::query()->where('temp_product_id', $temp->id)->first();
                if ($tempEcom) {
                    EcommerceItemDetails::query()->where('item_id', $item->id)->delete();
                    $tempEcom->update(['item_id' => $item->id, 'temp_product_id' => null]);
                }
            }

            $tempSeo = ItemSeoData::query()->where('temp_item_id', $temp->id)->first();
            if ($tempSeo) {
                ItemSeoData::query()->where('item_id', $item->id)->delete();
                $tempSeo->update(['item_id' => $item->id, 'temp_item_id' => null]);
            }

            Translation::query()
                ->where('translationable_type', Item::class)
                ->where('translationable_id', $item->id)
                ->delete();

            Translation::query()
                ->whereIn('translationable_type', [TempProduct::class, 'TempProduct'])
                ->where('translationable_id', $temp->id)
                ->update([
                    'translationable_type' => Item::class,
                    'translationable_id' => $item->id,
                ]);

            Taxable::query()
                ->where('taxable_type', Item::class)
                ->where('taxable_id', $item->id)
                ->delete();

            Taxable::query()
                ->where('taxable_type', TempProduct::class)
                ->where('taxable_id', $temp->id)
                ->update([
                    'taxable_type' => Item::class,
                    'taxable_id' => $item->id,
                ]);

            $temp->delete();

            DB::afterCommit(function () use ($oldImage, $oldImages, $oldVideo, $item): void {
                $disk = FileStorage::disk();
                if ($oldImage && $oldImage !== $item->image) {
                    Storage::disk($disk)->delete('product/' . ltrim($oldImage, '/'));
                }
                if ($oldVideo && $oldVideo !== $item->video) {
                    Storage::disk($disk)->delete('product/' . ltrim($oldVideo, '/'));
                }
                $newImgs = collect($item->images ?? [])->map(fn ($v) => is_array($v) ? ($v['img'] ?? null) : $v)->filter()->all();
                foreach ($oldImages as $img) {
                    $name = is_array($img) ? ($img['img'] ?? null) : $img;
                    if ($name && ! in_array($name, $newImgs, true)) {
                        Storage::disk($disk)->delete('product/' . ltrim($name, '/'));
                    }
                }
            });

            return $item->fresh();
        });
    }

    /**
     * Reject a staged TempProduct with an optional review note.
     */
    public function deny(int $tempId, ?string $note = null): TempProduct
    {
        $temp = TempProduct::query()->findOrFail($tempId);
        $temp->is_rejected = true;
        $temp->note = $note;
        $temp->save();

        return $temp->fresh();
    }

    /**
     * @return array<int, int>
     */
    private function decodeIds(mixed $raw): array
    {
        if (is_array($raw)) {
            return array_values(array_filter(array_map('intval', $raw)));
        }

        if (! is_string($raw) || trim($raw) === '') {
            return [];
        }

        $decoded = json_decode($raw, true);

        return is_array($decoded) ? array_values(array_filter(array_map('intval', $decoded))) : [];
    }

    private function normalizeJson(string $raw): string
    {
        if (trim($raw) === '') {
            return '[]';
        }

        $decoded = json_decode($raw, true);

        return json_encode(is_array($decoded) ? $decoded : []);
    }

    private function resolveTopCategoryId(int $categoryId, string $categoryIdsJson): ?int
    {
        $decoded = json_decode($categoryIdsJson, true);
        if (is_array($decoded)) {
            foreach ($decoded as $entry) {
                if ((int) ($entry['position'] ?? 0) === 1 && ! empty($entry['id'])) {
                    return (int) $entry['id'];
                }
            }
        }

        if ($categoryId <= 0) {
            return null;
        }

        $category = Category::query()->find($categoryId, ['id', 'parent_id']);

        return $category && $category->parent_id > 0 ? (int) $category->parent_id : $categoryId;
    }
}
