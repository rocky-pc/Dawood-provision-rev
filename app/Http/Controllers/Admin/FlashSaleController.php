<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\FlashSale;
use App\Models\FlashSaleItem;
use App\Models\Item;
use App\Models\Module;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class FlashSaleController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $flashSales = FlashSale::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $saleIds = $flashSales->pluck('id')->all();
        $saleItems = empty($saleIds)
            ? collect()
            : FlashSaleItem::query()
                ->whereIn('flash_sale_id', $saleIds)
                ->get()
                ->groupBy('flash_sale_id');

        $flashSales->through(function (FlashSale $fs) use ($saleItems) {
            $fs->setAttribute('items', $saleItems->get($fs->id, collect())->values());

            return $fs;
        });

        return Inertia::render('Marketing/FlashSales', [
            'flashSales' => $flashSales,
            'modules' => Module::query()->where('status', true)->orderBy('id')->get(['id', 'module_name', 'module_type']),
            'items' => Item::query()->where('status', true)->orderBy('name')->get(['id', 'name', 'price', 'stock', 'store_id', 'module_id']),
            'filters' => [
                'search' => $search,
                'module_id' => $moduleId ?: null,
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse|JsonResponse
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:100'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'admin_discount_percentage' => ['required', 'numeric', 'min:0', 'max:100'],
            'store_discount_percentage' => ['required_without:vendor_discount_percentage', 'nullable', 'numeric', 'min:0', 'max:100'],
            'vendor_discount_percentage' => ['required_without:store_discount_percentage', 'nullable', 'numeric', 'min:0', 'max:100'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'is_publish' => ['nullable', 'boolean'],
        ]);

        $adminPct = (float) $data['admin_discount_percentage'];
        $storePct = (float) ($data['store_discount_percentage'] ?? $data['vendor_discount_percentage'] ?? 0);

        if (abs(($adminPct + $storePct) - 100.0) > 0.001) {
            return $this->errorResponse(
                $request,
                'Invalid distribution of discount: admin_discount_percentage + store_discount_percentage must equal 100.',
                422,
            );
        }

        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);

        $flashSale = FlashSale::query()->create([
            'title' => $data['title'],
            'module_id' => $moduleId,
            'admin_discount_percentage' => $adminPct,
            'vendor_discount_percentage' => $storePct,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'is_publish' => array_key_exists('is_publish', $data) ? (bool) $data['is_publish'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Flash sale created successfully.',
                'flash_sale' => $flashSale,
            ], 201);
        }

        return back()->with('success', 'Flash sale created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $flashSale = FlashSale::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:100'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'admin_discount_percentage' => ['required', 'numeric', 'min:0', 'max:100'],
            'store_discount_percentage' => ['required_without:vendor_discount_percentage', 'nullable', 'numeric', 'min:0', 'max:100'],
            'vendor_discount_percentage' => ['required_without:store_discount_percentage', 'nullable', 'numeric', 'min:0', 'max:100'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'is_publish' => ['nullable', 'boolean'],
        ]);

        $adminPct = (float) $data['admin_discount_percentage'];
        $storePct = (float) ($data['store_discount_percentage'] ?? $data['vendor_discount_percentage'] ?? 0);

        if (abs(($adminPct + $storePct) - 100.0) > 0.001) {
            return $this->errorResponse(
                $request,
                'Invalid distribution of discount: admin_discount_percentage + store_discount_percentage must equal 100.',
                422,
            );
        }

        $flashSale->update([
            'title' => $data['title'],
            'module_id' => (int) ($data['module_id'] ?? $flashSale->module_id),
            'admin_discount_percentage' => $adminPct,
            'vendor_discount_percentage' => $storePct,
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'is_publish' => array_key_exists('is_publish', $data) ? (bool) $data['is_publish'] : $flashSale->is_publish,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Flash sale updated successfully.',
                'flash_sale' => $flashSale->fresh(),
            ]);
        }

        return back()->with('success', 'Flash sale updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $flashSale = FlashSale::query()->findOrFail($id);
        $data = $request->validate([
            'is_publish' => ['nullable', 'boolean'],
            'status' => ['nullable', 'boolean'],
        ]);

        $next = $data['is_publish'] ?? $data['status'] ?? ! $flashSale->is_publish;
        $flashSale->is_publish = (bool) $next;
        $flashSale->save();

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'is_publish' => (bool) $flashSale->is_publish,
                'status' => (bool) $flashSale->is_publish,
            ]);
        }

        return back()->with('success', 'Flash sale publish status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $flashSale = FlashSale::query()->findOrFail($id);

        DB::transaction(function () use ($flashSale): void {
            FlashSaleItem::query()->where('flash_sale_id', $flashSale->id)->delete();
            $flashSale->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Flash sale deleted.']);
        }

        return back()->with('success', 'Flash sale deleted.');
    }

    public function addProduct(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $flashSale = FlashSale::query()->findOrFail($id);

        $data = $request->validate([
            'item_id' => ['required', 'integer', 'exists:items,id'],
            'stock' => ['required', 'integer', 'min:1'],
            'discount' => ['required', 'numeric', 'gt:0'],
            'discount_type' => ['required', 'in:percent,percentage,amount'],
            'status' => ['nullable', 'boolean'],
        ]);

        $itemId = (int) $data['item_id'];

        if (FlashSaleItem::query()->where('flash_sale_id', $flashSale->id)->where('item_id', $itemId)->exists()) {
            return $this->errorResponse($request, 'Item already exists in this flash sale.', 422);
        }

        $item = Item::query()->findOrFail($itemId);

        if ((int) $data['stock'] > (int) $item->stock) {
            return $this->errorResponse($request, 'Item stock exceeded.', 422);
        }

        $discountType = $data['discount_type'] === 'percentage' ? 'percent' : $data['discount_type'];
        $discountAmount = $discountType === 'percent'
            ? round(((float) $item->price * (float) $data['discount']) / 100, 3)
            : round((float) $data['discount'], 3);

        if ($discountAmount >= (float) $item->price) {
            return $this->errorResponse($request, 'Item discount amount exceeded item price.', 422);
        }

        $salePrice = max(0.0, round((float) $item->price - $discountAmount, 3));

        $pivot = FlashSaleItem::query()->create([
            'flash_sale_id' => $flashSale->id,
            'item_id' => $item->id,
            'stock' => (int) $data['stock'],
            'sold' => 0,
            'available_stock' => (int) $data['stock'],
            'discount_type' => $discountType,
            'discount' => (float) $data['discount'],
            'discount_amount' => $discountAmount,
            'price' => $salePrice,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'Product added to flash sale.',
                'flash_sale_item' => $pivot,
            ], 201);
        }

        return back()->with('success', 'Product added to flash sale.');
    }

    public function removeProduct(Request $request, int $itemPivotId): RedirectResponse|JsonResponse
    {
        $pivot = FlashSaleItem::query()->findOrFail($itemPivotId);
        $pivot->delete();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'Product removed from flash sale.']);
        }

        return back()->with('success', 'Product removed from flash sale.');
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
