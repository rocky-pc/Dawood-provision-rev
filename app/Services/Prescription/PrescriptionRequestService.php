<?php

namespace App\Services\Prescription;

use App\Models\Item;
use App\Models\PharmacyStoreItem;
use App\Models\PrescriptionOffer;
use App\Models\PrescriptionOfferItem;
use App\Models\PrescriptionRequest;
use App\Models\Store;
use App\Models\User;
use App\Models\Zone;
use App\Services\Order\DeliveryChargeService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

class PrescriptionRequestService
{
    public const STATUS_PENDING = 'pending';

    public const STATUS_ASSIGNED = 'assigned';

    public const STATUS_APPROVED = 'approved';

    public const STATUS_CANCELLED = 'cancelled';

    public function __construct(private readonly DeliveryChargeService $deliveryChargeService)
    {
    }

    public function getAdminList(int $moduleId, ?int $adminZoneId, array $filters = [], int $perPage = 20): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $status = $filters['status'] ?? null;
        $orderType = $filters['order_type'] ?? null;
        $zoneId = $adminZoneId ?? (! empty($filters['zone_id']) ? (int) $filters['zone_id'] : null);
        $from = $filters['from'] ?? null;
        $to = $filters['to'] ?? null;

        $paginator = PrescriptionRequest::query()
            ->where('module_id', $moduleId)
            ->when($zoneId !== null, fn (Builder $q) => $q->where('zone_id', $zoneId))
            ->when(in_array($status, [self::STATUS_PENDING, self::STATUS_ASSIGNED, self::STATUS_APPROVED, self::STATUS_CANCELLED], true), fn (Builder $q) => $q->where('status', $status))
            ->when(in_array($orderType, ['delivery', 'take_away'], true), fn (Builder $q) => $q->where('order_type', $orderType))
            ->when($from, fn (Builder $q) => $q->whereDate('created_at', '>=', $from))
            ->when($to, fn (Builder $q) => $q->whereDate('created_at', '<=', $to))
            ->when($search !== '', function (Builder $q) use ($search) {
                $userIds = User::query()
                    ->where('f_name', 'like', "%{$search}%")
                    ->orWhere('l_name', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%")
                    ->pluck('id');

                $q->where(function (Builder $sub) use ($search, $userIds) {
                    $sub->where('id', 'like', "%{$search}%")
                        ->when($userIds->isNotEmpty(), fn (Builder $u) => $u->orWhereIn('user_id', $userIds));
                });
            })
            ->orderByDesc('id')
            ->paginate($perPage)
            ->withQueryString();

        $this->enrichCollection($paginator->getCollection());

        return $paginator;
    }

    public function findForAdmin(int $moduleId, ?int $adminZoneId, int $id): ?PrescriptionRequest
    {
        $rx = PrescriptionRequest::query()
            ->where('module_id', $moduleId)
            ->when($adminZoneId !== null, fn (Builder $q) => $q->where('zone_id', $adminZoneId))
            ->find($id);

        if (! $rx) {
            return null;
        }

        $this->enrichCollection(new Collection([$rx]));

        return $rx;
    }

    public function detailPayload(PrescriptionRequest $rx): array
    {
        $offers = PrescriptionOffer::query()
            ->where('prescription_request_id', $rx->id)
            ->orderByDesc('id')
            ->get();

        $offerIds = $offers->pluck('id')->all();
        $storeIds = $offers->pluck('store_id')->filter()->unique()->all();
        $stores = Store::query()->whereIn('id', $storeIds)->get(['id', 'name', 'phone', 'email'])->keyBy('id');

        $itemsByOffer = PrescriptionOfferItem::query()
            ->whereIn('prescription_offer_id', $offerIds)
            ->get()
            ->groupBy('prescription_offer_id');

        $enrichedOffers = $offers->map(function (PrescriptionOffer $offer) use ($stores, $itemsByOffer) {
            $store = $stores->get($offer->store_id);
            $lines = $itemsByOffer->get($offer->id, collect());

            return [
                'id' => $offer->id,
                'store_id' => $offer->store_id,
                'store_name' => $store?->name,
                'status' => $offer->status,
                'stock_reserved' => (bool) $offer->stock_reserved,
                'distance' => $offer->distance,
                'delivery_fee' => $offer->delivery_fee,
                'items' => $lines->values()->all(),
            ];
        })->values()->all();

        $assignableStores = ($rx->status === self::STATUS_PENDING && $offers->isEmpty())
            ? $this->eligibleStores($rx)->orderBy('name')->get(['id', 'name', 'phone', 'email'])
            : collect();

        return [
            'prescriptionRequest' => $rx,
            'offers' => $enrichedOffers,
            'assignableStores' => $assignableStores,
        ];
    }

    public function eligibleStores(PrescriptionRequest $rx): Builder
    {
        return Store::query()
            ->where('module_id', $rx->module_id)
            ->where('zone_id', $rx->zone_id)
            ->where('status', 1)
            ->where('prescription_order', 1)
            ->where($rx->order_type === 'take_away' ? 'take_away' : 'delivery', 1);
    }

    /**
     * @return array{ok: bool, status: int, message: string, prescriptionRequest?: PrescriptionRequest}
     */
    public function assign(PrescriptionRequest $rx, int $storeId): array
    {
        return DB::transaction(function () use ($rx, $storeId): array {
            $locked = PrescriptionRequest::query()->lockForUpdate()->find($rx->id);
            if (! $locked || $locked->status !== self::STATUS_PENDING) {
                return ['ok' => false, 'status' => 422, 'message' => 'Only a pending prescription request can be assigned.'];
            }

            if (PrescriptionOffer::query()->where('prescription_request_id', $locked->id)->exists()) {
                return ['ok' => false, 'status' => 422, 'message' => 'Request already has an offer and cannot be reassigned.'];
            }

            if (! $this->eligibleStores($locked)->whereKey($storeId)->exists()) {
                return ['ok' => false, 'status' => 422, 'message' => 'Selected store is not an eligible prescription pharmacy in this zone.'];
            }

            $locked->update([
                'status' => self::STATUS_ASSIGNED,
                'assigned_store_id' => $storeId,
                'assigned_at' => now(),
            ]);

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Prescription request assigned to pharmacy.',
                'prescriptionRequest' => $locked->fresh(),
            ];
        });
    }

    /**
     * Either approve an existing offer (`offer_id`) or submit a new pharmacy offer (`store_id` + `items`)
     * with stock reservation.
     *
     * @return array{ok: bool, status: int, message: string, offer?: PrescriptionOffer, prescriptionRequest?: PrescriptionRequest}
     */
    public function submitOrApproveOffer(PrescriptionRequest $rx, array $data): array
    {
        if (! empty($data['offer_id'])) {
            return $this->approveOffer($rx, (int) $data['offer_id']);
        }

        $storeId = (int) ($data['store_id'] ?? $rx->assigned_store_id ?? 0);
        $items = (array) ($data['items'] ?? []);

        if ($storeId <= 0 || $items === []) {
            return ['ok' => false, 'status' => 422, 'message' => 'Store ID and at least one offer item are required.'];
        }

        return DB::transaction(function () use ($rx, $storeId, $items, $data): array {
            $locked = PrescriptionRequest::query()->lockForUpdate()->find($rx->id);
            if (! $locked || in_array($locked->status, [self::STATUS_CANCELLED, self::STATUS_APPROVED], true)) {
                return ['ok' => false, 'status' => 422, 'message' => 'Prescription request is closed.'];
            }

            if ($locked->status === self::STATUS_ASSIGNED && (int) $locked->assigned_store_id !== $storeId) {
                return ['ok' => false, 'status' => 422, 'message' => 'Request is assigned to another pharmacy.'];
            }

            $store = $this->eligibleStores($locked)->whereKey($storeId)->first();
            if (! $store) {
                return ['ok' => false, 'status' => 422, 'message' => 'Store is not an eligible pharmacy in this zone.'];
            }

            if (PrescriptionOffer::query()->where('prescription_request_id', $locked->id)->where('store_id', $storeId)->exists()) {
                return ['ok' => false, 'status' => 422, 'message' => 'Store has already submitted an offer for this request.'];
            }

            // Validate and reserve stock for available/alternative lines
            $resolvedLines = [];
            foreach ($items as $line) {
                $lineType = (string) ($line['type'] ?? 'available');
                $itemId = ! empty($line['item_id']) ? (int) $line['item_id'] : null;
                $qty = max(1, (int) ($line['quantity'] ?? 1));

                $item = $itemId ? Item::query()->find($itemId) : null;
                $storeListing = $itemId
                    ? PharmacyStoreItem::query()->where('store_id', $storeId)->where('item_id', $itemId)->first()
                    : null;

                if (in_array($lineType, ['available', 'alternative'], true)) {
                    $stockAvailable = $storeListing ? (int) $storeListing->stock : (int) ($item?->stock ?? 0);
                    if (! $item || $stockAvailable < $qty) {
                        return ['ok' => false, 'status' => 422, 'message' => 'Insufficient pharmacy stock for offered medicine.'];
                    }
                }

                $resolvedLines[] = [
                    'type' => $lineType,
                    'item' => $item,
                    'store_listing' => $storeListing,
                    'item_id' => $itemId,
                    'variant' => $line['variant'] ?? null,
                    'name' => $line['name'] ?? $item?->name ?? 'Medicine',
                    'quantity' => $qty,
                    'price' => (float) ($line['price'] ?? $storeListing?->price ?? $item?->price ?? 0),
                    'discount' => (float) ($line['discount'] ?? $storeListing?->discount ?? $item?->discount ?? 0),
                    'discount_type' => (string) ($line['discount_type'] ?? $storeListing?->discount_type ?? $item?->discount_type ?? 'percent'),
                ];
            }

            $distance = (float) ($data['distance'] ?? 1.0);
            $deliveryQuote = $this->deliveryChargeService->quote([
                'store' => $store,
                'zone_id' => $locked->zone_id,
                'module_id' => $locked->module_id,
                'order_type' => $locked->order_type,
                'distance' => $distance,
            ]);

            $offer = PrescriptionOffer::query()->create([
                'prescription_request_id' => $locked->id,
                'store_id' => $storeId,
                'status' => 'submitted',
                'stock_reserved' => true,
                'distance' => $distance,
                'delivery_fee' => $deliveryQuote['delivery_charge'],
            ]);

            foreach ($resolvedLines as $line) {
                PrescriptionOfferItem::query()->create([
                    'prescription_offer_id' => $offer->id,
                    'type' => $line['type'],
                    'item_id' => $line['item_id'],
                    'variant' => $line['variant'],
                    'name' => $line['name'],
                    'quantity' => $line['quantity'],
                    'price' => $line['price'],
                    'discount' => $line['discount'],
                    'discount_type' => $line['discount_type'],
                ]);

                if (in_array($line['type'], ['available', 'alternative'], true)) {
                    if ($line['store_listing']) {
                        $line['store_listing']->decrement('stock', $line['quantity']);
                    } elseif ($line['item']) {
                        $line['item']->decrement('stock', $line['quantity']);
                    }
                }
            }

            if (! empty($data['approve'])) {
                return $this->approveOffer($locked, $offer->id);
            }

            return [
                'ok' => true,
                'status' => 201,
                'message' => 'Prescription offer submitted and stock reserved.',
                'offer' => $offer->fresh(),
                'prescriptionRequest' => $locked->fresh(),
            ];
        });
    }

    /**
     * @return array{ok: bool, status: int, message: string, offer?: PrescriptionOffer, prescriptionRequest?: PrescriptionRequest}
     */
    public function approveOffer(PrescriptionRequest $rx, int $offerId): array
    {
        return DB::transaction(function () use ($rx, $offerId): array {
            $locked = PrescriptionRequest::query()->lockForUpdate()->find($rx->id);
            $offer = PrescriptionOffer::query()
                ->where('prescription_request_id', $rx->id)
                ->whereKey($offerId)
                ->first();

            if (! $locked || ! $offer) {
                return ['ok' => false, 'status' => 404, 'message' => 'Prescription offer not found.'];
            }

            if (! in_array($locked->status, [self::STATUS_PENDING, self::STATUS_ASSIGNED], true)) {
                return ['ok' => false, 'status' => 422, 'message' => 'Prescription request cannot approve an offer in its current status.'];
            }

            $locked->update([
                'status' => self::STATUS_APPROVED,
                'assigned_store_id' => $offer->store_id,
                'assigned_at' => $locked->assigned_at ?? now(),
            ]);

            $offer->update(['status' => 'approved']);

            $otherOffers = PrescriptionOffer::query()
                ->where('prescription_request_id', $locked->id)
                ->whereKeyNot($offer->id)
                ->where('status', 'submitted')
                ->get();

            foreach ($otherOffers as $other) {
                $this->releaseOfferStock($other);
                $other->update(['status' => 'not_accepted']);
            }

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Prescription offer approved.',
                'offer' => $offer->fresh(),
                'prescriptionRequest' => $locked->fresh(),
            ];
        });
    }

    /**
     * @return array{ok: bool, status: int, message: string, prescriptionRequest?: PrescriptionRequest}
     */
    public function cancel(PrescriptionRequest $rx): array
    {
        return DB::transaction(function () use ($rx): array {
            $locked = PrescriptionRequest::query()->lockForUpdate()->find($rx->id);
            if (! $locked) {
                return ['ok' => false, 'status' => 404, 'message' => 'Prescription request not found.'];
            }

            if (in_array($locked->status, [self::STATUS_CANCELLED, self::STATUS_APPROVED], true)) {
                return ['ok' => false, 'status' => 422, 'message' => 'Prescription request is already finalized.'];
            }

            $locked->update([
                'status' => self::STATUS_CANCELLED,
                'cancelled_at' => now(),
            ]);

            $offers = PrescriptionOffer::query()
                ->where('prescription_request_id', $locked->id)
                ->where('stock_reserved', true)
                ->get();

            foreach ($offers as $offer) {
                $this->releaseOfferStock($offer);
            }

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Prescription request cancelled and reserved stock released.',
                'prescriptionRequest' => $locked->fresh(),
            ];
        });
    }

    private function releaseOfferStock(PrescriptionOffer $offer): void
    {
        if (! $offer->stock_reserved) {
            return;
        }

        $lines = PrescriptionOfferItem::query()
            ->where('prescription_offer_id', $offer->id)
            ->whereIn('type', ['available', 'alternative'])
            ->get();

        foreach ($lines as $line) {
            if (! $line->item_id || ! $line->quantity) {
                continue;
            }
            $storeListing = PharmacyStoreItem::query()
                ->where('store_id', $offer->store_id)
                ->where('item_id', $line->item_id)
                ->first();

            if ($storeListing) {
                $storeListing->increment('stock', (int) $line->quantity);
            } else {
                Item::query()->whereKey($line->item_id)->increment('stock', (int) $line->quantity);
            }
        }

        $offer->update(['stock_reserved' => false]);
    }

    private function enrichCollection(Collection $items): void
    {
        if ($items->isEmpty()) {
            return;
        }

        $userIds = $items->pluck('user_id')->filter()->unique()->all();
        $zoneIds = $items->pluck('zone_id')->filter()->unique()->all();
        $storeIds = $items->pluck('assigned_store_id')->filter()->unique()->all();
        $rxIds = $items->pluck('id')->all();

        $users = User::query()->whereIn('id', $userIds)->get(['id', 'f_name', 'l_name', 'phone', 'email'])->keyBy('id');
        $zones = Zone::query()->whereIn('id', $zoneIds)->get(['id', 'name'])->keyBy('id');
        $stores = Store::query()->whereIn('id', $storeIds)->get(['id', 'name', 'phone'])->keyBy('id');
        $offerCounts = PrescriptionOffer::query()
            ->selectRaw('prescription_request_id, count(*) as total')
            ->whereIn('prescription_request_id', $rxIds)
            ->groupBy('prescription_request_id')
            ->pluck('total', 'prescription_request_id');

        foreach ($items as $rx) {
            $rx->setAttribute('customer', $users->get($rx->user_id));
            $rx->setAttribute('zone', $zones->get($rx->zone_id));
            $rx->setAttribute('assigned_store', $stores->get($rx->assigned_store_id));
            $rx->setAttribute('offers_count', (int) ($offerCounts[$rx->id] ?? 0));
        }
    }
}
