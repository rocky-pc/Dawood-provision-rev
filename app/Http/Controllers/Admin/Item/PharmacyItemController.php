<?php

namespace App\Http\Controllers\Admin\Item;

use App\Http\Controllers\Controller;
use App\Models\Admin;
use App\Models\Attribute;
use App\Models\Category;
use App\Models\CommonCondition;
use App\Models\GenericName;
use App\Models\Item;
use App\Models\MedicineForm;
use App\Models\Module;
use App\Models\Store;
use App\Models\StoreCategory;
use App\Models\Unit;
use App\Models\Zone;
use App\Services\Item\PharmacyItemService;
use App\Services\Item\VariationService;
use App\Support\FileStorage;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

class PharmacyItemController extends Controller
{
    public function __construct(
        private readonly PharmacyItemService $pharmacyService,
        private readonly VariationService $variationService,
    ) {
    }

    public function index(Request $request): Response
    {
        $moduleId = $this->pharmacyModuleId($request);
        $filters = $request->only(['search', 'category_id', 'status']);

        return Inertia::render('Pharmacy/MasterItems', [
            'items' => $this->pharmacyService->listMasterItems($moduleId, $filters),
            'categories' => Category::query()->where('module_id', $moduleId)->where('status', true)->orderBy('name')->get(['id', 'name', 'parent_id', 'position']),
            'units' => Unit::query()->orderBy('unit')->get(['id', 'unit']),
            'commonConditions' => CommonCondition::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'medicineForms' => MedicineForm::query()->where('status', true)->orderBy('name')->get(['id', 'name']),
            'attributes' => Attribute::query()->orderBy('name')->get(['id', 'name']),
            'genericNames' => GenericName::query()->orderBy('generic_name')->get(['id', 'generic_name']),
            'filters' => $filters,
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'description' => ['nullable', 'string'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'sub_category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'unit_id' => ['nullable', 'integer', 'exists:units,id'],
            'price' => ['required', 'numeric', 'min:0'],
            'strength' => ['nullable', 'string', 'max:100'],
            'common_condition_id' => ['nullable', 'integer', 'exists:common_conditions,id'],
            'condition_id' => ['nullable', 'integer', 'exists:common_conditions,id'],
            'medicine_form_id' => ['nullable', 'integer', 'exists:medicine_forms,id'],
            'manufacturer' => ['nullable', 'string', 'max:255'],
            'unit_value' => ['nullable', 'string', 'max:255'],
            'generic_name' => ['nullable', 'string', 'max:255'],
            'is_basic' => ['nullable', 'boolean'],
            'is_prescription_required' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'alternative_ids' => ['nullable', 'array'],
            'alternative_ids.*' => ['integer', 'exists:items,id'],
            'attribute_ids' => ['nullable', 'array'],
            'choice_options' => ['nullable', 'array'],
            'variations' => ['nullable', 'array'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:255'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        if ($request->hasFile('image')) {
            $data['image'] = FileStorage::uploadImage('product', $request->file('image'));
        }

        if ($request->has('choice_no')) {
            $parsed = $this->variationService->choiceVariations($request->all());
            if ($parsed['error']) {
                return response()->json(['message' => $parsed['error']], 422);
            }
            $data['choice_options'] = $parsed['choice_options'];
            $data['variations'] = $parsed['variations'];
        }

        $item = $this->pharmacyService->createMasterItem($moduleId, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Master medicine created.', 'item' => $item], 201);
        }

        return back()->with('success', 'Master medicine created.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);
        $item = Item::query()->whereNull('store_id')->where('module_id', $moduleId)->findOrFail($id);

        if ($this->soldOutsideZone($item, Auth::guard('admin')->user())) {
            return $this->zoneBlockedResponse($request);
        }

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'short_description' => ['nullable', 'string', 'max:1000'],
            'description' => ['nullable', 'string'],
            'category_id' => ['sometimes', 'integer', 'exists:categories,id'],
            'sub_category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'unit_id' => ['nullable', 'integer', 'exists:units,id'],
            'price' => ['sometimes', 'numeric', 'min:0'],
            'strength' => ['nullable', 'string', 'max:100'],
            'common_condition_id' => ['nullable', 'integer', 'exists:common_conditions,id'],
            'condition_id' => ['nullable', 'integer', 'exists:common_conditions,id'],
            'medicine_form_id' => ['nullable', 'integer', 'exists:medicine_forms,id'],
            'manufacturer' => ['nullable', 'string', 'max:255'],
            'unit_value' => ['nullable', 'string', 'max:255'],
            'generic_name' => ['nullable', 'string', 'max:255'],
            'is_basic' => ['nullable', 'boolean'],
            'is_prescription_required' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
            'alternative_ids' => ['nullable', 'array'],
            'alternative_ids.*' => ['integer', 'exists:items,id'],
            'attribute_ids' => ['nullable', 'array'],
            'choice_options' => ['nullable', 'array'],
            'variations' => ['nullable', 'array'],
            'meta_title' => ['nullable', 'string', 'max:255'],
            'meta_description' => ['nullable', 'string', 'max:255'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        if ($request->hasFile('image')) {
            $data['image'] = FileStorage::uploadImage('product', $request->file('image'), $item->image);
        }

        if ($request->has('choice_no')) {
            $parsed = $this->variationService->choiceVariations($request->all());
            if ($parsed['error']) {
                return response()->json(['message' => $parsed['error']], 422);
            }
            $data['choice_options'] = $parsed['choice_options'];
            $data['variations'] = $parsed['variations'];
        }

        $updated = $this->pharmacyService->updateMasterItem($item, $data);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Master medicine updated.', 'item' => $updated]);
        }

        return back()->with('success', 'Master medicine updated.');
    }

    public function requests(Request $request): Response
    {
        $moduleId = $this->pharmacyModuleId($request);
        $admin = Auth::guard('admin')->user();
        $filters = $request->only(['search', 'approval']);

        return Inertia::render('Pharmacy/Approvals', [
            'requests' => $this->pharmacyService->listRequests($moduleId, $filters, $admin?->zone_id),
            'filters' => [
                'search' => (string) ($filters['search'] ?? ''),
                'approval' => ($filters['approval'] ?? 'pending') === 'rejected' ? 'rejected' : 'pending',
            ],
        ]);
    }

    public function approve(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);
        $item = Item::query()->whereNull('store_id')->where('module_id', $moduleId)->findOrFail($id);

        if ($this->soldOutsideZone($item, Auth::guard('admin')->user())) {
            return $this->zoneBlockedResponse($request);
        }

        $approved = $this->pharmacyService->approve($moduleId, $item->id);
        if (! $approved) {
            $message = 'This item request was already reviewed or no longer exists.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Pharmacy item approved.', 'item' => $approved]);
        }

        return back()->with('success', 'Pharmacy item request approved.');
    }

    public function deny(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);
        $item = Item::query()->whereNull('store_id')->where('module_id', $moduleId)->findOrFail($id);

        if ($this->soldOutsideZone($item, Auth::guard('admin')->user())) {
            return $this->zoneBlockedResponse($request);
        }

        $data = $request->validate(['note' => ['nullable', 'string', 'max:1000']]);
        $denied = $this->pharmacyService->deny($moduleId, $item->id, $data['note'] ?? null);

        if (! $denied) {
            $message = 'This item request was already reviewed or no longer exists.';
            if ($this->wantsRawJson($request)) {
                return response()->json(['message' => $message], 422);
            }

            return back()->with('error', $message);
        }

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Pharmacy item denied.', 'item' => $denied]);
        }

        return back()->with('success', 'Pharmacy item request denied.');
    }

    public function storeItems(Request $request): Response
    {
        $moduleId = $this->pharmacyModuleId($request);
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $filters = $request->only(['search', 'store_id', 'item_id', 'zone_id']);

        return Inertia::render('Pharmacy/StoreItems', [
            'storeItems' => $this->pharmacyService->listStoreItems($moduleId, $filters, $scopedZoneId),
            'masterItems' => Item::query()->whereNull('store_id')->where('module_id', $moduleId)->where('is_approved', true)->orderBy('name')->get(['id', 'name', 'price']),
            'stores' => Store::withoutGlobalScopes()->where('module_id', $moduleId)->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))->orderBy('name')->get(['id', 'name', 'zone_id']),
            'storeCategories' => StoreCategory::query()->where('module_id', $moduleId)->orderBy('name')->get(['id', 'name', 'store_id']),
            'filters' => $filters,
        ]);
    }

    public function saveStoreItem(Request $request): RedirectResponse|JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $data = $request->validate([
            'item_id' => ['required', 'integer', 'exists:items,id'],
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'store_category_id' => ['nullable', 'integer', 'exists:store_categories,id'],
            'price' => ['required', 'numeric', 'min:0'],
            'discount' => ['nullable', 'numeric', 'min:0'],
            'discount_type' => ['nullable', 'in:percent,amount'],
            'stock' => ['required', 'integer', 'min:0'],
            'maximum_cart_quantity' => ['nullable', 'integer', 'min:1'],
            'variations' => ['nullable'],
            'status' => ['nullable', 'boolean'],
            'recommended' => ['nullable', 'boolean'],
        ]);

        $storeItem = $this->pharmacyService->saveStoreItem($moduleId, $data, $scopedZoneId);

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => 'Pharmacy store item saved.', 'storeItem' => $storeItem], 201);
        }

        return back()->with('success', 'Pharmacy store item saved.');
    }

    public function stock(Request $request): Response
    {
        $moduleId = $this->pharmacyModuleId($request);
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;
        $filters = $request->only(['search', 'store_id', 'zone_id', 'max_stock']);

        return Inertia::render('Pharmacy/Stock', [
            'storeItems' => $this->pharmacyService->listLowStock($moduleId, $filters, $scopedZoneId),
            'zones' => Zone::query()->when($scopedZoneId, fn ($q, $z) => $q->whereKey($z))->orderBy('name')->get(['id', 'name']),
            'stores' => Store::withoutGlobalScopes()->where('module_id', $moduleId)->when($scopedZoneId, fn ($q, $z) => $q->where('zone_id', $z))->orderBy('name')->get(['id', 'name']),
            'filters' => $filters,
        ]);
    }

    public function updateStock(Request $request): RedirectResponse|JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);
        $admin = Auth::guard('admin')->user();
        $scopedZoneId = $admin?->zone_id ? (int) $admin->zone_id : null;

        $data = $request->validate([
            'store_item_id' => ['required', 'integer', 'exists:pharmacy_store_items,id'],
            'stock' => ['required', 'integer', 'min:0'],
            'variation_stock' => ['nullable', 'array'],
        ]);

        $storeItem = $this->pharmacyService->updateStoreStock(
            $moduleId,
            (int) $data['store_item_id'],
            (int) $data['stock'],
            $data['variation_stock'] ?? [],
            $scopedZoneId
        );

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Pharmacy stock updated.', 'storeItem' => $storeItem]);
        }

        return back()->with('success', 'Pharmacy stock updated.');
    }

    public function searchAlternatives(Request $request): JsonResponse
    {
        $moduleId = $this->pharmacyModuleId($request);
        $search = trim((string) $request->query('search', ''));
        $exceptId = $request->query('except_id') ? (int) $request->query('except_id') : null;

        $items = $this->pharmacyService->searchAlternatives($moduleId, $search, $exceptId);

        return response()->json(['items' => $items]);
    }

    public function soldOutsideZone(Item|int $item, ?Admin $admin = null): bool
    {
        return $this->pharmacyService->soldOutsideZone($item, $admin);
    }

    private function pharmacyModuleId(Request $request): int
    {
        if (config('module.current_module_type') === 'pharmacy' && config('module.current_module_id')) {
            return (int) config('module.current_module_id');
        }

        $requested = $request->query('module_id') ?? $request->input('module_id');
        if ($requested) {
            $mod = Module::query()->where('id', (int) $requested)->where('module_type', 'pharmacy')->first();
            if ($mod) {
                return (int) $mod->id;
            }
        }

        $fallback = Module::query()->where('module_type', 'pharmacy')->orderBy('id')->value('id');
        abort_unless($fallback, 404, 'Pharmacy module not found.');

        return (int) $fallback;
    }

    private function zoneBlockedResponse(Request $request): JsonResponse
    {
        $message = 'This medicine is also sold in other zones. Only an all-zone admin can review or modify it.';

        if ($this->wantsRawJson($request)) {
            return response()->json(['message' => $message], 403);
        }

        abort(403, $message);
    }

    private function wantsRawJson(Request $request): bool
    {
        return $request->expectsJson() && ! $request->header('X-Inertia');
    }
}
