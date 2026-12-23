<?php

namespace App\Http\Controllers\Admin\Promotion;

use App\Http\Controllers\Controller;
use App\Models\BogoOffer;
use App\Models\BogoOfferItem;
use App\Models\BogoOfferStore;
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

class BogoOfferController extends Controller
{
    public function index(Request $request): Response
    {
        $search = trim((string) $request->query('search', ''));
        $moduleId = $request->query('module_id') ? (int) $request->query('module_id') : (int) (config('module.current_module_id') ?: 0);

        $offers = BogoOffer::query()
            ->when($moduleId > 0, fn ($q) => $q->where('module_id', $moduleId))
            ->when($search !== '', fn ($q) => $q->where('title', 'like', "%{$search}%"))
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $offerIds = $offers->pluck('id')->all();
        $enrollments = empty($offerIds)
            ? collect()
            : BogoOfferStore::query()
                ->whereIn('bogo_offer_id', $offerIds)
                ->get()
                ->groupBy('bogo_offer_id');

        $offers->through(function (BogoOffer $offer) use ($enrollments) {
            $offer->setAttribute('enrollments', $enrollments->get($offer->id, collect())->values());

            return $offer;
        });

        return Inertia::render('Marketing/Bogo', [
            'offers' => $offers,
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
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'buy_qty' => ['required', 'integer', 'min:1'],
            'get_qty' => ['required', 'integer', 'min:1'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'usage_limit_total' => ['nullable', 'integer', 'min:1'],
            'usage_limit_per_customer' => ['nullable', 'integer', 'min:1'],
            'order_types' => ['nullable', 'array'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image') ? FileStorage::uploadImage('bogo', $request->file('image')) : null;
        $moduleId = (int) ($data['module_id'] ?? config('module.current_module_id') ?: 1);

        $offer = BogoOffer::query()->create([
            'module_id' => $moduleId,
            'title' => $data['title'],
            'description' => $data['description'] ?? null,
            'image' => $image,
            'buy_qty' => (int) $data['buy_qty'],
            'get_qty' => (int) $data['get_qty'],
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'usage_limit_total' => $data['usage_limit_total'] ?? null,
            'usage_limit_per_customer' => $data['usage_limit_per_customer'] ?? null,
            'total_uses' => 0,
            'order_types' => $data['order_types'] ?? ['delivery', 'take_away'],
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : true,
            'slug' => Str::slug($data['title']).'-'.Str::lower(Str::random(4)),
            'admin_id' => auth('admin')->id() ?: 1,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'BOGO offer created successfully.',
                'offer' => $offer,
            ], 201);
        }

        return back()->with('success', 'BOGO offer created successfully.');
    }

    public function update(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $offer = BogoOffer::query()->findOrFail($id);

        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'description' => ['nullable', 'string'],
            'module_id' => ['nullable', 'integer', 'exists:modules,id'],
            'buy_qty' => ['required', 'integer', 'min:1'],
            'get_qty' => ['required', 'integer', 'min:1'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'usage_limit_total' => ['nullable', 'integer', 'min:1'],
            'usage_limit_per_customer' => ['nullable', 'integer', 'min:1'],
            'order_types' => ['nullable', 'array'],
            'status' => ['nullable', 'boolean'],
            'image' => ['nullable', 'image', 'max:2048'],
        ]);

        $image = $request->hasFile('image')
            ? FileStorage::uploadImage('bogo', $request->file('image'), $offer->image)
            : $offer->image;

        $offer->update([
            'module_id' => (int) ($data['module_id'] ?? $offer->module_id),
            'title' => $data['title'],
            'description' => $data['description'] ?? $offer->description,
            'image' => $image,
            'buy_qty' => (int) $data['buy_qty'],
            'get_qty' => (int) $data['get_qty'],
            'start_date' => $data['start_date'],
            'end_date' => $data['end_date'],
            'usage_limit_total' => array_key_exists('usage_limit_total', $data) ? $data['usage_limit_total'] : $offer->usage_limit_total,
            'usage_limit_per_customer' => array_key_exists('usage_limit_per_customer', $data) ? $data['usage_limit_per_customer'] : $offer->usage_limit_per_customer,
            'order_types' => $data['order_types'] ?? $offer->order_types,
            'status' => array_key_exists('status', $data) ? (bool) $data['status'] : $offer->status,
        ]);

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'message' => 'BOGO offer updated successfully.',
                'offer' => $offer->fresh(),
            ]);
        }

        return back()->with('success', 'BOGO offer updated successfully.');
    }

    public function status(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $offer = BogoOffer::query()->findOrFail($id);
        $data = $request->validate(['status' => ['nullable', 'boolean']]);

        $offer->status = array_key_exists('status', $data) ? (bool) $data['status'] : ! $offer->status;
        $offer->save();

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'status' => (bool) $offer->status]);
        }

        return back()->with('success', 'BOGO offer status updated.');
    }

    public function destroy(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $offer = BogoOffer::query()->findOrFail($id);

        DB::transaction(function () use ($offer): void {
            $enrollmentIds = BogoOfferStore::query()->where('bogo_offer_id', $offer->id)->pluck('id');
            if ($enrollmentIds->isNotEmpty()) {
                BogoOfferItem::query()->whereIn('bogo_offer_store_id', $enrollmentIds)->delete();
                BogoOfferStore::query()->whereIn('id', $enrollmentIds)->delete();
            }
            $offer->delete();
        });

        if ($this->wantsRawJson($request)) {
            return response()->json(['ok' => true, 'message' => 'BOGO offer deleted.']);
        }

        return back()->with('success', 'BOGO offer deleted.');
    }

    public function enrollStore(Request $request, int $id): RedirectResponse|JsonResponse
    {
        $offer = BogoOffer::query()->findOrFail($id);

        $data = $request->validate([
            'store_id' => ['required', 'integer', 'exists:stores,id'],
            'status' => ['nullable', 'in:pending,approved,rejected'],
            'rejection_reason' => ['nullable', 'string', 'max:255'],
            'bundle_price' => ['nullable', 'numeric', 'min:0'],
        ]);

        $status = $data['status'] ?? 'approved';

        $enrollment = BogoOfferStore::query()->updateOrCreate(
            [
                'bogo_offer_id' => $offer->id,
                'store_id' => (int) $data['store_id'],
            ],
            [
                'status' => $status,
                'rejection_reason' => $data['rejection_reason'] ?? null,
                'requested_by' => 'admin',
                'rejected_by' => $status === 'rejected' ? 'admin' : null,
                'checked' => true,
                'joined_at' => $status === 'approved' ? now() : null,
                'bundle_price' => $data['bundle_price'] ?? null,
            ]
        );

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'Store enrollment saved.',
                'enrollment' => $enrollment,
            ], 201);
        }

        return back()->with('success', 'Store enrolled in BOGO offer.');
    }

    public function enrollItems(Request $request, int $enrollmentId): RedirectResponse|JsonResponse
    {
        $enrollment = BogoOfferStore::query()->findOrFail($enrollmentId);
        $offer = BogoOffer::query()->findOrFail($enrollment->bogo_offer_id);

        $data = $request->validate([
            'items' => ['required', 'array', 'min:1'],
            'items.*.item_id' => ['required', 'integer', 'exists:items,id'],
            'items.*.type' => ['required', 'in:buy,get'],
            'items.*.quantity' => ['nullable', 'integer', 'min:1'],
            'items.*.variations' => ['nullable', 'array'],
            'items.*.add_on_ids' => ['nullable', 'array'],
            'items.*.add_on_qtys' => ['nullable', 'array'],
        ]);

        $buyQty = 0;
        $getQty = 0;
        foreach ($data['items'] as $line) {
            $qty = (int) ($line['quantity'] ?? 1);
            if ($line['type'] === 'buy') {
                $buyQty += $qty;
            } else {
                $getQty += $qty;
            }
        }

        if ($buyQty !== (int) $offer->buy_qty || $getQty !== (int) $offer->get_qty) {
            return $this->errorResponse(
                $request,
                "Enrolled quantities must match offer shape (buy {$offer->buy_qty}, get {$offer->get_qty}).",
                422,
            );
        }

        $itemsMap = Item::query()
            ->whereIn('id', collect($data['items'])->pluck('item_id')->unique()->all())
            ->get()
            ->keyBy('id');

        foreach ($data['items'] as $line) {
            $item = $itemsMap->get((int) $line['item_id']);
            if (! $item || (int) $item->store_id !== (int) $enrollment->store_id) {
                return $this->errorResponse($request, 'Selected item does not belong to the enrolled store.', 422);
            }
        }

        $created = DB::transaction(function () use ($data, $enrollment, $itemsMap): array {
            BogoOfferItem::query()->where('bogo_offer_store_id', $enrollment->id)->delete();

            $rows = [];
            $bundlePrice = 0.0;

            foreach ($data['items'] as $line) {
                /** @var Item $item */
                $item = $itemsMap->get((int) $line['item_id']);
                $qty = (int) ($line['quantity'] ?? 1);
                $isBuy = $line['type'] === 'buy';
                $frozenOriginal = (float) $item->price;
                $frozenPrice = $isBuy ? $frozenOriginal : 0.0;

                if ($isBuy) {
                    $bundlePrice += $frozenPrice * $qty;
                }

                $rows[] = BogoOfferItem::query()->create([
                    'bogo_offer_store_id' => $enrollment->id,
                    'item_id' => $item->id,
                    'type' => $line['type'],
                    'quantity' => $qty,
                    'item_name' => (string) $item->name,
                    'item_image' => $item->image,
                    'price' => $frozenPrice,
                    'original_price' => $frozenOriginal,
                    'variations' => $line['variations'] ?? [],
                    'add_on_ids' => $line['add_on_ids'] ?? [],
                    'add_on_qtys' => $line['add_on_qtys'] ?? [],
                ]);
            }

            $enrollment->update(['bundle_price' => round($bundlePrice, 2)]);

            return $rows;
        });

        if ($this->wantsRawJson($request)) {
            return response()->json([
                'ok' => true,
                'message' => 'BOGO enrollment items saved.',
                'items' => $created,
                'bundle_price' => $enrollment->fresh()->bundle_price,
            ], 201);
        }

        return back()->with('success', 'BOGO enrollment items saved.');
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
