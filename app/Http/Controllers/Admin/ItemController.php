<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\AddOn;
use App\Models\Allergy;
use App\Models\Attribute;
use App\Models\Brand;
use App\Models\BusinessSetting;
use App\Models\Category;
use App\Models\CommonCondition;
use App\Models\EcommerceItemDetails;
use App\Models\GenericName;
use App\Models\Item;
use App\Models\ItemGenericName;
use App\Models\ItemSeoData;
use App\Models\MedicineForm;
use App\Models\Module;
use App\Models\Nutrition;
use App\Models\PharmacyItemDetails;
use App\Models\Review;
use App\Models\Store;
use App\Models\StoreCategory;
use App\Models\Tag;
use App\Models\TempProduct;
use App\Models\Unit;
use App\Models\Zone;
use App\Services\Item\TempProductService;
use App\Services\Item\VariationService;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;
use Rap2hpoutre\FastExcel\FastExcel;

class ItemController extends Controller
{
    public function __construct(
        private readonly VariationService $variationService,
        private readonly TempProductService $tempProductService,
    ) {
    }

    public function list(Request $request): Response
    {
        $moduleId = (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : ($request->query('zone_id') ? (int) $request->query('zone_id') : null);
        $search = trim((string) $request->query('search', ''));
        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : null;
        $categoryId = $request->query('category_id') ? (int) $request->query('category_id') : null;
        $status = $request->query('status');

        $items = Item::query()
            ->with(['store:id,name,zone_id', 'category:id,name,parent_id', 'unit:id,unit', 'module:id,module_name,module_type'])
            ->where('module_id', $moduleId)
            ->where('is_approved', true)
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($storeId, fn ($q, $s) => $q->where('store_id', $s))
            ->when($categoryId, fn ($q, $c) => $q->where(fn ($sub) => $sub->where('category_id', $c)->orWhere('top_category_id', $c)))
            ->when($status !== null && $status !== '' && in_array((string) $status, ['0', '1'], true), fn ($q) => $q->where('status', (bool) ((int) $status)))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $pendingCount = (int) (BusinessSetting::query()->where('key', 'product_approval')->value('value') ?? 0) === 1
            ? TempProduct::query()->where('module_id', $moduleId)->where('is_rejected', false)->count()
            : 0;

        return Inertia::render('Items/Index', [
            'items' => $items,
            'stores' => Store::withoutGlobalScopes()->where('module_id', $moduleId)->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))->orderBy('name')->get(['id', 'name']),
            'categories' => Category::query()->where('module_id', $moduleId)->where('position', 0)->orderBy('name')->get(['id', 'name']),
            'zones' => Zone::query()->when($scopedZoneId, fn ($q, $z) => $q->whereKey($z))->orderBy('name')->get(['id', 'name']),
            'pendingApprovalsCount' => $pendingCount,
            'filters' => [
                'search' => $search,
                'store_id' => $storeId,
                'category_id' => $categoryId,
                'zone_id' => $scopedZoneId,
                'status' => $status,
                'module_id' => $moduleId,
            ],
        ]);
    }

    public function create(Request $request): Response
    {
        return Inertia::render('Items/Form', $this->formProps($request));
    }

    public function edit(Request $request, int $id): Response
    {
        $item = Item::query()
            ->with(['ecommerceItemDetails', 'pharmacyItemDetails', 'tags:id,tag', 'nutritions:id,nutrition', 'allergies:id,allergy'])
            ->findOrFail($id);

        $this->authorizeItemZone($item);

        return Inertia::render('Items/Form', $this->formProps($request, $item));
    }

    public function show(int $id): Response
    {
        $item = Item::query()
            ->with(['store:id,name,zone_id', 'category:id,name,parent_id', 'unit:id,unit', 'module:id,module_name,module_type', 'ecommerceItemDetails', 'pharmacyItemDetails', 'tags:id,tag', 'nutritions:id,nutrition', 'allergies:id,allergy'])
            ->findOrFail($id);

        $this->authorizeItemZone($item);

        $reviews = Review::query()->where('item_id', $item->id)->orderByDesc('id')->paginate(15);
        $pendingTemp = TempProduct::query()->where('item_id', $item->id)->first();
        $seoData = ItemSeoData::query()->where('item_id', $item->id)->first();

        return Inertia::render('Items/Show', [
            'item' => $item,
            'reviews' => $reviews,
            'pendingRequest' => $pendingTemp,
            'seoData' => $seoData,
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $moduleId = (int) ($request->input('module_id') ?: (config('module.current_module_id') ?: 1));
        $module = Module::query()->findOrFail($moduleId);

        $validated = $request->validate([
            'name' => ['required'],
            'description' => ['nullable'],
            'short_description' => ['nullable', 'string'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'sub_category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'store_category_id' => ['nullable', 'integer', 'exists:store_categories,id'],
            'unit_id' => ['nullable', 'integer', 'exists:units,id'],
            'price' => ['required', 'numeric', 'min:0'],
            'tax' => ['nullable', 'numeric', 'min:0'],
            'tax_type' => ['nullable', 'in:percent,amount'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percent,amount'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'current_stock' => ['nullable', 'integer', 'min:0'],
            'maximum_cart_quantity' => ['nullable', 'integer', 'min:1'],
            'veg' => ['nullable', 'boolean'],
            'organic' => ['nullable', 'boolean'],
            'is_halal' => ['nullable', 'boolean'],
            'recommended' => ['nullable', 'boolean'],
            'new_tag' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'available_time_starts' => ['nullable', 'string', 'max:20'],
            'available_time_ends' => ['nullable', 'string', 'max:20'],
            'brand_id' => ['nullable', 'integer', 'exists:brands,id'],
            'image' => ['nullable', 'image', 'max:2048'],
            'item_images.*' => ['nullable', 'image', 'max:2048'],
        ]);

        $store = Store::withoutGlobalScopes()->findOrFail($validated['store_id']);
        $admin = Auth::guard('admin')->user();
        if ($admin?->zone_id !== null && (int) $store->zone_id !== (int) $admin->zone_id) {
            abort(403, 'Cannot create item for a store outside your assigned zone.');
        }

        $price = (float) $validated['price'];
        $discount = (float) ($validated['discount'] ?? 0);
        $discountType = (string) ($validated['discount_type'] ?? 'percent');
        $effectiveDiscount = $discountType === 'percent' ? ($price * $discount / 100) : $discount;

        if ($effectiveDiscount > 0 && $price <= $effectiveDiscount) {
            $message = 'Discount must be less than the unit price.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->withErrors(['discount' => $message])->withInput();
        }

        [$choiceOptions, $variations, $foodVariations, $variationError] = $this->resolveVariationsFromRequest($request, $module->module_type);
        if ($variationError !== null) {
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $variationError], 422);
            }

            return back()->withErrors(['variations' => $variationError])->withInput();
        }

        $name = $this->extractLocalizedString($request->input('name'));
        $description = $this->extractLocalizedString($request->input('description'));
        $topCategoryId = (int) $validated['category_id'];
        $categoryId = (int) ($validated['sub_category_id'] ?? $topCategoryId);

        $image = $request->hasFile('image') ? FileStorage::uploadImage('product', $request->file('image')) : null;
        $gallery = [];
        if ($request->hasFile('item_images')) {
            foreach ((array) $request->file('item_images') as $file) {
                $gallery[] = ['img' => FileStorage::uploadImage('product', $file), 'storage' => FileStorage::disk()];
            }
        }

        $item = DB::transaction(function () use (
            $validated,
            $name,
            $description,
            $image,
            $gallery,
            $categoryId,
            $topCategoryId,
            $store,
            $module,
            $price,
            $discount,
            $discountType,
            $choiceOptions,
            $variations,
            $foodVariations,
            $request
        ): Item {
            $item = Item::query()->create([
                'name' => $name,
                'description' => $description,
                'short_description' => $validated['short_description'] ?? null,
                'image' => $image,
                'images' => $gallery,
                'category_id' => $categoryId,
                'top_category_id' => $topCategoryId,
                'category_ids' => json_encode(array_values(array_filter([
                    ['id' => $topCategoryId, 'position' => 1],
                    ! empty($validated['sub_category_id']) ? ['id' => (int) $validated['sub_category_id'], 'position' => 2] : null,
                ]))),
                'store_id' => $store->id,
                'store_category_id' => $validated['store_category_id'] ?? null,
                'zone_id' => $store->zone_id,
                'module_id' => $module->id,
                'unit_id' => $validated['unit_id'] ?? ($request->input('unit') ? (int) $request->input('unit') : null),
                'price' => $price,
                'tax' => (float) ($validated['tax'] ?? 0),
                'tax_type' => $validated['tax_type'] ?? 'percent',
                'discount' => $discount,
                'discount_type' => $discountType,
                'stock' => (int) ($validated['current_stock'] ?? $validated['stock'] ?? 0),
                'maximum_cart_quantity' => $validated['maximum_cart_quantity'] ?? null,
                'veg' => (bool) ($validated['veg'] ?? false),
                'organic' => (bool) ($validated['organic'] ?? false),
                'is_halal' => (bool) ($validated['is_halal'] ?? false),
                'recommended' => (bool) ($validated['recommended'] ?? false),
                'new_tag' => (bool) ($validated['new_tag'] ?? false),
                'status' => array_key_exists('status', $validated) ? (bool) $validated['status'] : true,
                'is_approved' => true,
                'available_time_starts' => $validated['available_time_starts'] ?? '00:00:00',
                'available_time_ends' => $validated['available_time_ends'] ?? '23:59:59',
                'attributes' => json_encode($request->input('attribute_id', $request->input('attributes', []))),
                'choice_options' => json_encode($choiceOptions),
                'variations' => json_encode($variations),
                'food_variations' => json_encode($foodVariations),
                'add_ons' => json_encode($request->input('addon_ids', $request->input('add_ons', []))),
            ]);

            $item->slug = Str::slug($item->name) . '-' . $item->id;
            $item->save();

            $this->syncItemSideTables($item, $request, $module->module_type);

            return $item->fresh();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Item created successfully.', 'item' => $item], 201);
        }

        return redirect()->route('admin.item.list')->with('success', 'Item created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = Item::query()->findOrFail($id);
        $this->authorizeItemZone($item);
        $module = Module::query()->findOrFail($item->module_id);

        $validated = $request->validate([
            'name' => ['required'],
            'description' => ['nullable'],
            'short_description' => ['nullable', 'string'],
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'sub_category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'store_id' => ['sometimes', 'integer', 'exists:stores,id'],
            'store_category_id' => ['nullable', 'integer', 'exists:store_categories,id'],
            'unit_id' => ['nullable', 'integer', 'exists:units,id'],
            'price' => ['sometimes', 'numeric', 'min:0'],
            'tax' => ['nullable', 'numeric', 'min:0'],
            'tax_type' => ['nullable', 'in:percent,amount'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percent,amount'],
            'stock' => ['nullable', 'integer', 'min:0'],
            'current_stock' => ['nullable', 'integer', 'min:0'],
            'maximum_cart_quantity' => ['nullable', 'integer', 'min:1'],
            'veg' => ['nullable', 'boolean'],
            'organic' => ['nullable', 'boolean'],
            'is_halal' => ['nullable', 'boolean'],
            'recommended' => ['nullable', 'boolean'],
            'new_tag' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'available_time_starts' => ['nullable', 'string', 'max:20'],
            'available_time_ends' => ['nullable', 'string', 'max:20'],
            'brand_id' => ['nullable', 'integer', 'exists:brands,id'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $price = array_key_exists('price', $validated) ? (float) $validated['price'] : (float) $item->price;
        $discount = array_key_exists('discount', $validated) ? (float) ($validated['discount'] ?? 0) : (float) $item->discount;
        $discountType = (string) ($validated['discount_type'] ?? $item->discount_type);
        $effectiveDiscount = $discountType === 'percent' ? ($price * $discount / 100) : $discount;

        if ($effectiveDiscount > 0 && $price <= $effectiveDiscount) {
            $message = 'Discount must be less than the unit price.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->withErrors(['discount' => $message])->withInput();
        }

        [$choiceOptions, $variations, $foodVariations, $variationError] = $this->resolveVariationsFromRequest($request, $module->module_type, $item);
        if ($variationError !== null) {
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $variationError], 422);
            }

            return back()->withErrors(['variations' => $variationError])->withInput();
        }

        $topCategoryId = (int) ($validated['category_id'] ?? $item->top_category_id ?? $item->category_id);
        $categoryId = (int) ($validated['sub_category_id'] ?? $validated['category_id'] ?? $item->category_id);
        $image = $request->hasFile('image') ? FileStorage::uploadImage('product', $request->file('image'), $item->image) : $item->image;

        DB::transaction(function () use (
            $item,
            $validated,
            $request,
            $module,
            $price,
            $discount,
            $discountType,
            $topCategoryId,
            $categoryId,
            $image,
            $choiceOptions,
            $variations,
            $foodVariations
        ): void {
            $item->update([
                'name' => $this->extractLocalizedString($request->input('name')),
                'description' => $request->has('description') ? $this->extractLocalizedString($request->input('description')) : $item->description,
                'short_description' => array_key_exists('short_description', $validated) ? $validated['short_description'] : $item->short_description,
                'image' => $image,
                'category_id' => $categoryId,
                'top_category_id' => $topCategoryId,
                'category_ids' => json_encode(array_values(array_filter([
                    ['id' => $topCategoryId, 'position' => 1],
                    ! empty($validated['sub_category_id']) ? ['id' => (int) $validated['sub_category_id'], 'position' => 2] : null,
                ]))),
                'store_category_id' => array_key_exists('store_category_id', $validated) ? $validated['store_category_id'] : $item->store_category_id,
                'unit_id' => array_key_exists('unit_id', $validated) ? $validated['unit_id'] : $item->unit_id,
                'price' => $price,
                'tax' => array_key_exists('tax', $validated) ? (float) ($validated['tax'] ?? 0) : $item->tax,
                'tax_type' => $validated['tax_type'] ?? $item->tax_type,
                'discount' => $discount,
                'discount_type' => $discountType,
                'stock' => array_key_exists('current_stock', $validated) || array_key_exists('stock', $validated)
                    ? (int) ($validated['current_stock'] ?? $validated['stock'] ?? 0)
                    : $item->stock,
                'maximum_cart_quantity' => array_key_exists('maximum_cart_quantity', $validated) ? $validated['maximum_cart_quantity'] : $item->maximum_cart_quantity,
                'veg' => array_key_exists('veg', $validated) ? (bool) $validated['veg'] : $item->veg,
                'organic' => array_key_exists('organic', $validated) ? (bool) $validated['organic'] : $item->organic,
                'is_halal' => array_key_exists('is_halal', $validated) ? (bool) $validated['is_halal'] : $item->is_halal,
                'recommended' => array_key_exists('recommended', $validated) ? (bool) $validated['recommended'] : $item->recommended,
                'new_tag' => array_key_exists('new_tag', $validated) ? (bool) $validated['new_tag'] : $item->new_tag,
                'status' => array_key_exists('status', $validated) ? (bool) $validated['status'] : $item->status,
                'available_time_starts' => $validated['available_time_starts'] ?? $item->available_time_starts,
                'available_time_ends' => $validated['available_time_ends'] ?? $item->available_time_ends,
                'choice_options' => json_encode($choiceOptions),
                'variations' => json_encode($variations),
                'food_variations' => json_encode($foodVariations),
            ]);

            $this->syncItemSideTables($item, $request, $module->module_type);
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Item updated successfully.', 'item' => $item->fresh()]);
        }

        return redirect()->route('admin.item.list')->with('success', 'Item updated successfully.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = Item::query()->findOrFail($id);
        $this->authorizeItemZone($item);

        DB::transaction(function () use ($item): void {
            TempProduct::query()->where('item_id', $item->id)->delete();
            ItemSeoData::query()->where('item_id', $item->id)->delete();
            EcommerceItemDetails::query()->where('item_id', $item->id)->delete();
            PharmacyItemDetails::query()->where('item_id', $item->id)->delete();
            ItemGenericName::query()->where('item_id', $item->id)->delete();
            $item->tags()->detach();
            $item->nutritions()->detach();
            $item->allergies()->detach();
            $item->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Item deleted.']);
        }

        return back()->with('success', 'Item deleted successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = Item::query()->findOrFail($id);
        $this->authorizeItemZone($item);

        $data = $request->validate(['status' => ['nullable', 'boolean']]);
        $item->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $item->status;
        $item->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $item->status]);
        }

        return back()->with('success', 'Item status updated.');
    }

    public function isNew(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $item = Item::query()->findOrFail($id);
        $this->authorizeItemZone($item);

        $data = $request->validate(['new_tag' => ['nullable', 'boolean']]);
        $item->new_tag = array_key_exists('new_tag', $data) ? (bool) $data['new_tag'] : ! $item->new_tag;
        $item->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'new_tag' => (bool) $item->new_tag]);
        }

        return back()->with('success', 'Item new-tag updated.');
    }

    public function stockUpdate(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'product_id' => ['required', 'integer', 'exists:items,id'],
            'current_stock' => ['nullable', 'integer', 'min:0'],
            'stock' => ['nullable', 'integer', 'min:0'],
        ]);

        $item = Item::query()->findOrFail($data['product_id']);
        $this->authorizeItemZone($item);

        $stock = (int) ($data['current_stock'] ?? $data['stock'] ?? 0);
        $updated = $this->variationService->updateItemStock($item, $stock, $request->all());

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Stock updated.', 'item' => $updated]);
        }

        return back()->with('success', 'Stock updated successfully.');
    }

    public function variantCombination(Request $request): JsonResponse
    {
        $grid = $this->variationService->combinationGrid($request->all());

        return response()->json([
            'combinations' => $grid['combinations'],
            'rows' => $grid['rows'],
            'length' => $grid['length'],
        ]);
    }

    public function foodVariationGenerate(Request $request): JsonResponse
    {
        $options = (array) $request->input('options', []);
        $result = $this->variationService->foodVariations($options);

        if ($result['error'] !== null) {
            return response()->json(['message' => $result['error']], 422);
        }

        return response()->json([
            'variation' => json_encode($result['variations']),
            'variations' => $result['variations'],
        ]);
    }

    public function requestedItemView(Request $request): Response
    {
        $moduleId = (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $filters = $request->only(['search', 'status', 'store_id']);

        $requests = $this->tempProductService->approvalList($moduleId, $filters, $scopedZoneId);

        $selectedId = $request->query('id') ?? $request->query('temp_id') ?? $requests->first()?->id;
        $selectedDiff = null;
        if ($selectedId) {
            $temp = TempProduct::query()->find((int) $selectedId);
            if ($temp) {
                if ($scopedZoneId !== null) {
                    $storeZone = Store::withoutGlobalScopes()->whereKey($temp->store_id)->value('zone_id');
                    if ((int) $storeZone !== $scopedZoneId) {
                        abort(403, 'Cannot view approval request outside your assigned zone.');
                    }
                }
                $selectedDiff = $this->tempProductService->diffForReview($temp->id);
            }
        }

        return Inertia::render('Items/Approvals', [
            'requests' => $requests,
            'selectedDiff' => $selectedDiff,
            'filters' => $filters,
        ]);
    }

    public function approve(Request $request, int $tempId): RedirectResponse|JsonResponse
    {
        $temp = TempProduct::query()->findOrFail($tempId);
        $this->authorizeTempZone($temp);

        $item = $this->tempProductService->approve($temp->id);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Product approved.', 'item' => $item]);
        }

        return back()->with('success', 'Product approved successfully.');
    }

    public function deny(Request $request, int $tempId): RedirectResponse|JsonResponse
    {
        $temp = TempProduct::query()->findOrFail($tempId);
        $this->authorizeTempZone($temp);

        $data = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);
        $denied = $this->tempProductService->deny($temp->id, $data['note'] ?? null);

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Product denied.', 'tempProduct' => $denied]);
        }

        return back()->with('success', 'Product request denied.');
    }

    public function gallery(Request $request): Response
    {
        $moduleType = (string) config('module.current_module_type', 'grocery');
        if ($moduleType === 'pharmacy') {
            abort(404, 'Product Gallery is hidden for pharmacy module.');
        }

        $moduleId = (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $search = trim((string) $request->query('search', ''));
        $categoryId = $request->query('category_id') ? (int) $request->query('category_id') : null;
        $storeId = $request->query('store_id') ? (int) $request->query('store_id') : null;

        $items = Item::query()
            ->with(['store:id,name', 'category:id,name'])
            ->where('module_id', $moduleId)
            ->where('is_approved', true)
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->when($categoryId, fn ($q, $c) => $q->where(fn ($sub) => $sub->where('category_id', $c)->orWhere('top_category_id', $c)))
            ->when($storeId, fn ($q, $s) => $q->where('store_id', $s))
            ->when($search !== '', fn ($q) => $q->where('name', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(24)
            ->withQueryString();

        return Inertia::render('Items/Gallery', [
            'items' => $items,
            'categories' => Category::query()->where('module_id', $moduleId)->where('position', 0)->orderBy('name')->get(['id', 'name']),
            'stores' => Store::withoutGlobalScopes()->where('module_id', $moduleId)->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))->orderBy('name')->get(['id', 'name']),
            'filters' => [
                'search' => $search,
                'category_id' => $categoryId,
                'store_id' => $storeId,
            ],
        ]);
    }

    public function reviews(Request $request): Response
    {
        $moduleId = (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $search = trim((string) $request->query('search', ''));
        $rating = $request->query('rating') ? (int) $request->query('rating') : null;

        $reviews = Review::query()
            ->join('items', 'items.id', '=', 'reviews.item_id')
            ->leftJoin('users', 'users.id', '=', 'reviews.user_id')
            ->leftJoin('stores', 'stores.id', '=', 'reviews.store_id')
            ->where('reviews.module_id', $moduleId)
            ->when($scopedZoneId, fn ($q, $z) => $q->where('stores.zone_id', $z))
            ->when($rating, fn ($q, $r) => $q->where('reviews.rating', $r))
            ->when($search !== '', function ($q) use ($search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('items.name', 'like', "%{$search}%")
                        ->orWhere('reviews.comment', 'like', "%{$search}%");
                });
            })
            ->select([
                'reviews.*',
                'items.name as item_name',
                'stores.name as store_name',
                'users.f_name as customer_f_name',
                'users.l_name as customer_l_name',
            ])
            ->orderByDesc('reviews.id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('Items/Reviews', [
            'reviews' => $reviews,
            'filters' => [
                'search' => $search,
                'rating' => $rating,
            ],
        ]);
    }

    public function reviewStatus(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $review = Review::query()->findOrFail($id);

        $admin = Auth::guard('admin')->user();
        if ($admin?->zone_id !== null && $review->store_id) {
            $storeZone = Store::withoutGlobalScopes()->whereKey($review->store_id)->value('zone_id');
            if ((int) $storeZone !== (int) $admin->zone_id) {
                abort(403, 'Cannot update review outside your assigned zone.');
            }
        }

        $data = $request->validate(['status' => ['nullable', 'boolean']]);
        $review->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $review->status;
        $review->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $review->status]);
        }

        return back()->with('success', 'Review visibility updated.');
    }

    public function bulkImportIndex(Request $request): Response
    {
        $moduleId = (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));

        return Inertia::render('Items/BulkImportExport', [
            'moduleId' => $moduleId,
            'moduleType' => config('module.current_module_type', 'grocery'),
            'totalItems' => Item::query()->where('module_id', $moduleId)->where('is_approved', true)->count(),
        ]);
    }

    public function bulkImportStore(Request $request): RedirectResponse|JsonResponse
    {
        $request->validate([
            'file' => ['required', 'file', 'mimes:csv,xlsx,xls'],
        ]);

        $moduleId = (int) ($request->input('module_id') ?: (config('module.current_module_id') ?: 1));
        $rows = (new FastExcel())->import($request->file('file')->getRealPath());
        $imported = 0;

        DB::transaction(function () use ($rows, $moduleId, &$imported): void {
            foreach ($rows as $row) {
                $name = trim((string) ($row['Name'] ?? $row['name'] ?? ''));
                $categoryId = (int) ($row['CategoryId'] ?? $row['category_id'] ?? 0);
                $storeId = (int) ($row['StoreId'] ?? $row['store_id'] ?? 0);
                $price = (float) ($row['Price'] ?? $row['price'] ?? 0);

                if ($name === '' || $categoryId <= 0 || $storeId <= 0 || $price < 0) {
                    continue;
                }

                $store = Store::withoutGlobalScopes()->find($storeId);
                if (! $store) {
                    continue;
                }

                $subCategoryId = (int) ($row['SubCategoryId'] ?? $row['sub_category_id'] ?? 0);
                $effectiveCatId = $subCategoryId > 0 ? $subCategoryId : $categoryId;

                $item = Item::query()->create([
                    'name' => $name,
                    'description' => $row['Description'] ?? $row['description'] ?? null,
                    'category_id' => $effectiveCatId,
                    'top_category_id' => $categoryId,
                    'category_ids' => json_encode(array_values(array_filter([
                        ['id' => $categoryId, 'position' => 1],
                        $subCategoryId > 0 ? ['id' => $subCategoryId, 'position' => 2] : null,
                    ]))),
                    'store_id' => $store->id,
                    'zone_id' => $store->zone_id,
                    'module_id' => $moduleId,
                    'unit_id' => ! empty($row['UnitId']) ? (int) $row['UnitId'] : null,
                    'price' => $price,
                    'discount' => max(0, (float) ($row['Discount'] ?? 0)),
                    'discount_type' => (string) ($row['DiscountType'] ?? 'percent'),
                    'stock' => max(0, (int) ($row['Stock'] ?? 0)),
                    'status' => isset($row['Status']) ? in_array(strtolower((string) $row['Status']), ['1', 'active', 'true', 'yes'], true) : true,
                    'is_approved' => true,
                    'variations' => (string) ($row['Variations'] ?? '[]'),
                    'choice_options' => (string) ($row['ChoiceOptions'] ?? '[]'),
                    'food_variations' => (string) ($row['FoodVariations'] ?? '[]'),
                    'add_ons' => (string) ($row['AddOns'] ?? '[]'),
                    'attributes' => (string) ($row['Attributes'] ?? '[]'),
                ]);

                $item->slug = Str::slug($item->name) . '-' . $item->id;
                $item->save();
                $imported++;
            }
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Items imported successfully.', 'imported' => $imported]);
        }

        return back()->with('success', "Imported {$imported} items successfully.");
    }

    public function export(Request $request, string $type)
    {
        $moduleId = (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $rows = Item::query()
            ->with(['store:id,name', 'category:id,name'])
            ->where('module_id', $moduleId)
            ->where('is_approved', true)
            ->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))
            ->orderBy('id')
            ->get()
            ->map(fn (Item $i) => [
                'ID' => $i->id,
                'Name' => $i->name,
                'Store' => $i->store?->name ?? 'Master Catalog',
                'Category' => $i->category?->name ?? '',
                'Price' => $i->price,
                'Discount' => $i->discount,
                'Stock' => $i->stock ?? 0,
                'Status' => $i->status ? 'Active' : 'Inactive',
            ]);

        $ext = $type === 'csv' ? 'csv' : 'xlsx';

        return (new FastExcel($rows))->download("items.{$ext}");
    }

    private function formProps(Request $request, ?Item $item = null): array
    {
        $moduleId = $item ? (int) $item->module_id : (int) ($request->query('module_id') ?: (config('module.current_module_id') ?: 1));
        $module = Module::query()->find($moduleId);
        $moduleType = $module?->module_type ?? (string) config('module.current_module_type', 'grocery');
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        return [
            'item' => $item,
            'module' => $module,
            'moduleCapabilities' => config("module.{$moduleType}", config('module.grocery')),
            'categories' => Category::query()->where('module_id', $moduleId)->where('status', true)->orderBy('name')->get(['id', 'name', 'parent_id', 'position']),
            'stores' => Store::withoutGlobalScopes()->where('module_id', $moduleId)->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))->orderBy('name')->get(['id', 'name', 'zone_id']),
            'storeCategories' => StoreCategory::query()->where('module_id', $moduleId)->orderBy('name')->get(['id', 'name', 'store_id']),
            'units' => Unit::query()->orderBy('unit')->get(['id', 'unit']),
            'attributes' => Attribute::query()->orderBy('name')->get(['id', 'name']),
            'brands' => Brand::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'module_id']),
            'addons' => AddOn::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'price', 'store_id']),
            'tags' => Tag::query()->orderBy('tag')->get(['id', 'tag']),
            'nutritions' => Nutrition::query()->orderBy('nutrition')->get(['id', 'nutrition']),
            'allergies' => Allergy::query()->orderBy('allergy')->get(['id', 'allergy']),
            'genericNames' => GenericName::query()->orderBy('generic_name')->get(['id', 'generic_name']),
            'commonConditions' => CommonCondition::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'medicineForms' => MedicineForm::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
        ];
    }

    private function resolveVariationsFromRequest(Request $request, string $moduleType, ?Item $existing = null): array
    {
        if ($moduleType === 'food') {
            if ($request->has('options')) {
                $parsed = $this->variationService->foodVariations((array) $request->input('options', []));
                if ($parsed['error']) {
                    return [[], [], [], $parsed['error']];
                }

                return [[], [], $parsed['variations'], null];
            }

            if ($request->has('food_variations')) {
                $raw = $request->input('food_variations');
                $decoded = is_string($raw) ? (json_decode($raw, true) ?: []) : (array) $raw;

                return [[], [], $decoded, null];
            }

            return [
                [],
                [],
                $existing ? (json_decode((string) $existing->food_variations, true) ?: []) : [],
                null,
            ];
        }

        if ($request->has('choice_no')) {
            $parsed = $this->variationService->choiceVariations($request->all());
            if ($parsed['error']) {
                return [[], [], [], $parsed['error']];
            }

            return [$parsed['choice_options'], $parsed['variations'], [], null];
        }

        if ($request->has('variations')) {
            $rawVars = $request->input('variations');
            $decodedVars = is_string($rawVars) ? (json_decode($rawVars, true) ?: []) : (array) $rawVars;
            $rawChoices = $request->input('choice_options', []);
            $decodedChoices = is_string($rawChoices) ? (json_decode($rawChoices, true) ?: []) : (array) $rawChoices;

            return [$decodedChoices, $decodedVars, [], null];
        }

        return [
            $existing ? (json_decode((string) $existing->choice_options, true) ?: []) : [],
            $existing ? (json_decode((string) $existing->variations, true) ?: []) : [],
            [],
            null,
        ];
    }

    private function syncItemSideTables(Item $item, Request $request, string $moduleType): void
    {
        if ($request->has('tag_ids') || $request->has('tags')) {
            $tagIds = $this->resolveTaxonomyIds($request->input('tag_ids', $request->input('tags', [])), Tag::class, 'tag');
            $item->tags()->sync($tagIds);
        }

        if ($request->has('nutrition_ids') || $request->has('nutritions')) {
            $nutritionIds = $this->resolveTaxonomyIds($request->input('nutrition_ids', $request->input('nutritions', [])), Nutrition::class, 'nutrition');
            $item->nutritions()->sync($nutritionIds);
        }

        if ($request->has('allergy_ids') || $request->has('allergies')) {
            $allergyIds = $this->resolveTaxonomyIds($request->input('allergy_ids', $request->input('allergies', [])), Allergy::class, 'allergy');
            $item->allergies()->sync($allergyIds);
        }

        if (in_array($moduleType, ['ecommerce', 'grocery'], true) && $request->filled('brand_id')) {
            EcommerceItemDetails::query()->updateOrCreate(
                ['item_id' => $item->id],
                ['brand_id' => (int) $request->input('brand_id'), 'temp_product_id' => null]
            );
        }

        if ($moduleType === 'pharmacy') {
            PharmacyItemDetails::query()->updateOrCreate(
                ['item_id' => $item->id],
                [
                    'common_condition_id' => $request->input('condition_id', $request->input('common_condition_id')),
                    'medicine_form_id' => $request->input('medicine_form_id'),
                    'strength' => $request->input('strength'),
                    'is_basic' => (bool) $request->input('basic', $request->input('is_basic', false)),
                    'is_prescription_required' => (bool) $request->input('is_prescription_required', false),
                    'unit_value' => $request->input('unit_value'),
                    'manufacturer' => $request->input('manufacturer'),
                ]
            );
        }

        if ($request->filled('meta_title') || $request->filled('meta_description')) {
            ItemSeoData::query()->updateOrCreate(
                ['item_id' => $item->id],
                [
                    'title' => $request->input('meta_title'),
                    'description' => $request->input('meta_description'),
                ]
            );
        }
    }

    /**
     * @return array<int, int>
     */
    private function resolveTaxonomyIds(mixed $input, string $modelClass, string $column): array
    {
        $items = is_string($input) ? explode(',', $input) : (array) $input;
        $ids = [];

        foreach ($items as $entry) {
            if (is_numeric($entry)) {
                $ids[] = (int) $entry;
                continue;
            }
            $label = trim((string) $entry);
            if ($label !== '') {
                $ids[] = (int) $modelClass::query()->firstOrCreate([$column => $label])->id;
            }
        }

        return array_values(array_unique(array_filter($ids)));
    }

    private function extractLocalizedString(mixed $value): string
    {
        if (is_array($value)) {
            return (string) ($value['default'] ?? $value['en'] ?? reset($value) ?: '');
        }

        return (string) ($value ?? '');
    }

    private function authorizeItemZone(Item $item): void
    {
        $admin = Auth::guard('admin')->user();
        if (! $admin || $admin->zone_id === null) {
            return;
        }

        $itemZone = $item->zone_id ?: Store::withoutGlobalScopes()->whereKey($item->store_id)->value('zone_id');
        if ($itemZone !== null && (int) $itemZone !== (int) $admin->zone_id) {
            abort(403, 'Cannot manage item outside your assigned zone.');
        }
    }

    private function authorizeTempZone(TempProduct $temp): void
    {
        $admin = Auth::guard('admin')->user();
        if (! $admin || $admin->zone_id === null) {
            return;
        }

        $storeZone = Store::withoutGlobalScopes()->whereKey($temp->store_id)->value('zone_id');
        if ((int) $storeZone !== (int) $admin->zone_id) {
            abort(403, 'Cannot review item request outside your assigned zone.');
        }
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
