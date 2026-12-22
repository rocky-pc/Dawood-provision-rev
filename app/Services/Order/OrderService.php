<?php

namespace App\Services\Order;

use App\Models\BusinessSetting;
use App\Models\DeliveryMan;
use App\Models\OfflinePayments;
use App\Models\Order;
use App\Models\OrderPayment;
use App\Models\Store;
use App\Models\StoreSubscription;
use App\Models\Zone;
use App\Services\DeliveryMan\DeliveryManService;
use App\Support\FileStorage;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class OrderService
{
    public const STATUS_TABS = [
        'all',
        'scheduled',
        'repeat',
        'pending',
        'accepted',
        'processing',
        'item_on_the_way',
        'delivered',
        'canceled',
        'failed',
        'refunded',
    ];

    public function __construct(private readonly DeliveryManService $deliveryManService)
    {
    }

    public function filteredListQuery(
        array $filters,
        string $status,
        ?int $moduleId = null,
        ?int $adminZoneId = null,
        string $type = 'order',
    ): Builder {
        $search = trim((string) ($filters['search'] ?? ''));
        $zoneId = $adminZoneId ?? (! empty($filters['zone_id']) ? (int) $filters['zone_id'] : null);
        $storeId = ! empty($filters['store_id']) ? (int) $filters['store_id'] : (! empty($filters['vendor_id']) ? (int) $filters['vendor_id'] : null);
        $orderType = ! empty($filters['order_type']) ? (string) $filters['order_type'] : null;
        $paymentStatus = ! empty($filters['payment_status']) ? (string) $filters['payment_status'] : null;
        $fromDate = ! empty($filters['from_date']) ? (string) $filters['from_date'] : null;
        $toDate = ! empty($filters['to_date']) ? (string) $filters['to_date'] : null;

        $query = Order::query()
            ->with(['customer:id,f_name,l_name,phone,email', 'store:id,name,zone_id,module_id', 'delivery_man:id,f_name,l_name,phone', 'zone:id,name', 'module:id,module_name,module_type']);

        if ($type === 'parcel') {
            $query->where('order_type', 'parcel');
        } else {
            $query->where('order_type', '<>', 'parcel');
        }

        if ($moduleId !== null) {
            $query->where('orders.module_id', $moduleId);
        }

        if ($zoneId !== null) {
            $query->where('orders.zone_id', $zoneId);
        }

        if ($storeId !== null) {
            $query->where('orders.store_id', $storeId);
        }

        if ($orderType !== null && in_array($orderType, ['delivery', 'take_away', 'pos'], true)) {
            $query->where('orders.order_type', $orderType);
        }

        if ($paymentStatus !== null && in_array($paymentStatus, ['paid', 'unpaid', 'partially_paid'], true)) {
            $query->where('orders.payment_status', $paymentStatus);
        }

        if ($fromDate !== null && $toDate !== null) {
            $query->whereBetween('orders.created_at', [$fromDate . ' 00:00:00', $toDate . ' 23:59:59']);
        } elseif ($fromDate !== null) {
            $query->whereDate('orders.created_at', '>=', $fromDate);
        } elseif ($toDate !== null) {
            $query->whereDate('orders.created_at', '<=', $toDate);
        }

        if ($search !== '') {
            $query->where(function (Builder $sub) use ($search) {
                $sub->where('orders.id', 'like', "%{$search}%")
                    ->orWhere('orders.display_id', 'like', "%{$search}%")
                    ->orWhere('orders.transaction_reference', 'like', "%{$search}%")
                    ->orWhereHas('customer', function (Builder $c) use ($search) {
                        $c->where('f_name', 'like', "%{$search}%")
                            ->orWhere('l_name', 'like', "%{$search}%")
                            ->orWhere('phone', 'like', "%{$search}%");
                    })
                    ->orWhereHas('store', function (Builder $s) use ($search) {
                        $s->where('name', 'like', "%{$search}%");
                    });
            });
        }

        $this->applyStatusTab($query, $status);

        return $query->orderByDesc('orders.id');
    }

    public function applyStatusTab(Builder $query, string $status): Builder
    {
        if ($status === 'repeat') {
            return $query->whereNotNull('orders.repeat_type')
                ->where(function (Builder $sub) {
                    $sub->whereRaw(Order::seriesCurrentSql())
                        ->orWhere(function (Builder $rootOnly) {
                            $rootOnly->whereNull('orders.parent_order_id')
                                ->whereDoesntHave('childOrders');
                        });
                });
        }

        $query->withoutRepeatContainer();

        return match ($status) {
            'scheduled' => $query->where('orders.scheduled', true),
            'pending' => $query->where('orders.order_status', 'pending'),
            'accepted' => $query->where('orders.order_status', 'accepted'),
            'processing' => $query->whereIn('orders.order_status', ['confirmed', 'processing', 'handover']),
            'item_on_the_way' => $query->where('orders.order_status', 'picked_up'),
            'delivered' => $query->where('orders.order_status', 'delivered'),
            'canceled' => $query->where('orders.order_status', 'canceled'),
            'failed' => $query->where('orders.order_status', 'failed')->whereDoesntHave('offlinePayment'),
            'refunded' => $query->where('orders.order_status', 'refunded'),
            default => $query,
        };
    }

    /**
     * Assign or reassign a deliveryman from the Admin or Vendor panel.
     *
     * @return array{ok: bool, status: int, message: string, order?: Order}
     */
    public function assignDeliveryManFromPanel(?Order $order, int $deliveryManId, bool $vendorScope = false): array
    {
        if ($deliveryManId <= 0 || ! $order) {
            return ['ok' => false, 'status' => 400, 'message' => 'Invalid order or deliveryman ID.'];
        }

        if ((int) $order->delivery_man_id === $deliveryManId) {
            return ['ok' => false, 'status' => 400, 'message' => 'Order is already assigned to this deliveryman.'];
        }

        if ($order->hasOpenEarlierRepeat()) {
            return ['ok' => false, 'status' => 400, 'message' => 'Previous scheduled repeat order must be completed first.'];
        }

        $deliveryman = $this->deliveryManService->findAssignable(
            $deliveryManId,
            $order->zone_id,
            $vendorScope ? $order->store_id : null
        );

        if (! $deliveryman) {
            return ['ok' => false, 'status' => 400, 'message' => 'Deliveryman not available or not active/approved in this zone.'];
        }

        $dmMaxOrders = max(1, (int) BusinessSetting::getValue('dm_maximum_orders', 5));
        if ((int) $deliveryman->current_orders >= $dmMaxOrders) {
            return ['ok' => false, 'status' => 400, 'message' => 'Deliveryman maximum active order limit exceeded.'];
        }

        $deliveryman->loadMissing('wallet');
        $hasCodPayment = $order->orderPayments()->where('payment_method', 'cash_on_delivery')->exists();
        $cashInHand = (float) ($deliveryman->wallet?->collected_cash ?? 0);
        $overflowEnabled = (int) BusinessSetting::getValue('cash_in_hand_overflow_delivery_man', 0) === 1;
        $maxCash = (float) BusinessSetting::getValue('dm_max_cash_in_hand', 0);

        if ($overflowEnabled && $maxCash > 0 && ($order->payment_method === 'cash_on_delivery' || $hasCodPayment) && ($cashInHand + (float) $order->order_amount) >= $maxCash) {
            return ['ok' => false, 'status' => 400, 'message' => 'Deliveryman cash-in-hand limit exceeded.'];
        }

        return DB::transaction(function () use ($order, $deliveryman, $deliveryManId): array {
            $order->loadMissing('delivery_man');
            $previous = $order->delivery_man;

            if ($previous) {
                $previous->current_orders = max(0, (int) $previous->current_orders - 1);
                $previous->save();
            }

            $order->delivery_man_id = $deliveryManId;
            if (in_array($order->order_status, ['pending', 'confirmed'], true)) {
                $order->order_status = 'accepted';
            }
            $order->accepted = now();
            $order->save();

            $deliveryman->current_orders = (int) $deliveryman->current_orders + 1;
            $deliveryman->assigned_order_count = (int) $deliveryman->assigned_order_count + 1;
            $deliveryman->save();

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Deliveryman assigned successfully.',
                'order' => $order->fresh(['delivery_man']),
            ];
        });
    }

    public function assignableDeliveryMen(Order $order): Collection
    {
        $maxOrders = max(1, (int) BusinessSetting::getValue('dm_maximum_orders', 5));

        return DeliveryMan::query()
            ->with('wallet')
            ->where('status', 1)
            ->where('active', 1)
            ->where('application_status', 'approved')
            ->where('current_orders', '<', $maxOrders)
            ->when($order->zone_id, fn (Builder $q) => $q->where('zone_id', $order->zone_id))
            ->when($order->store_id, fn (Builder $q) => $q->where(fn ($sub) => $sub->whereNull('store_id')->orWhere('store_id', $order->store_id)))
            ->orderBy('current_orders')
            ->orderBy('f_name')
            ->get();
    }

    /**
     * Update delivery shipping address while validating zone containment when lat/lng are provided.
     *
     * @return array{ok: bool, status: int, message: string, order?: Order}
     */
    public function updateShippingAddress(Order $order, array $data): array
    {
        if (isset($data['latitude'], $data['longitude']) && $data['latitude'] !== '' && $data['longitude'] !== '') {
            $zoneId = $order->zone_id ?? $order->store?->zone_id;
            $zone = $zoneId ? Zone::query()->find($zoneId) : null;

            if ($zone && ! $zone->containsPoint((float) $data['latitude'], (float) $data['longitude'])) {
                return [
                    'ok' => false,
                    'status' => 422,
                    'message' => 'Delivery coordinates are outside the zone coverage area.',
                ];
            }
        }

        $address = [
            'contact_person_name' => $data['contact_person_name'],
            'contact_person_number' => $data['contact_person_number'],
            'address_type' => $data['address_type'],
            'address' => $data['address'] ?? null,
            'floor' => $data['floor'] ?? null,
            'road' => $data['road'] ?? null,
            'house' => $data['house'] ?? null,
            'latitude' => $data['latitude'] ?? null,
            'longitude' => $data['longitude'] ?? null,
        ];

        $order->delivery_address = json_encode($address);
        $order->save();

        return [
            'ok' => true,
            'status' => 200,
            'message' => 'Delivery address updated.',
            'order' => $order->fresh(),
        ];
    }

    /**
     * @param  array<int, UploadedFile>  $files
     * @return array{ok: bool, status: int, message: string, proof?: array}
     */
    public function addProof(Order $order, array $files): array
    {
        $existing = json_decode((string) $order->order_proof, true);
        if (! is_array($existing)) {
            $existing = [];
        }

        if (count($existing) + count($files) > 5) {
            return ['ok' => false, 'status' => 422, 'message' => 'Maximum 5 order proof photos allowed.'];
        }

        foreach ($files as $file) {
            if (! $file instanceof UploadedFile) {
                continue;
            }
            $filename = FileStorage::uploadImage('order', $file);
            $existing[] = ['img' => $filename, 'storage' => FileStorage::disk()];
        }

        $order->order_proof = json_encode(array_values($existing));
        $order->save();

        return [
            'ok' => true,
            'status' => 200,
            'message' => 'Order proof added.',
            'proof' => $existing,
        ];
    }

    /**
     * @return array{ok: bool, status: int, message: string, proof?: array}
     */
    public function removeProof(Order $order, string $name): array
    {
        $existing = json_decode((string) $order->order_proof, true);
        if (! is_array($existing)) {
            $existing = [];
        }

        if (count($existing) < 2) {
            return ['ok' => false, 'status' => 422, 'message' => 'Cannot delete the last remaining proof image.'];
        }

        $remaining = [];
        $removed = false;

        foreach ($existing as $entry) {
            $img = is_array($entry) ? ($entry['img'] ?? '') : (string) $entry;
            if (! $removed && $img === $name) {
                $removed = true;
                $disk = is_array($entry) ? ($entry['storage'] ?? FileStorage::disk()) : FileStorage::disk();
                Storage::disk($disk)->delete('order/' . ltrim($img, '/'));
                continue;
            }
            $remaining[] = $entry;
        }

        $order->order_proof = json_encode(array_values($remaining));
        $order->save();

        return [
            'ok' => true,
            'status' => 200,
            'message' => 'Order proof image removed.',
            'proof' => $remaining,
        ];
    }

    public function setTransactionReference(Order $order, string $reference): Order
    {
        $order->transaction_reference = $reference;
        $order->save();

        return $order->fresh();
    }

    public function offlineVerificationQuery(
        string $status,
        ?string $search = null,
        ?int $moduleId = null,
        ?int $adminZoneId = null,
    ): Builder {
        return Order::query()
            ->with(['customer:id,f_name,l_name,phone', 'store:id,name', 'offlinePayment', 'orderPayments'])
            ->whereHas('offlinePayment', function (Builder $q) use ($status) {
                if (in_array($status, ['pending', 'verified', 'denied'], true)) {
                    $q->where('status', $status);
                }
            })
            ->when($moduleId !== null, fn (Builder $q) => $q->where('module_id', $moduleId))
            ->when($adminZoneId !== null, fn (Builder $q) => $q->where('zone_id', $adminZoneId))
            ->when($search !== null && trim($search) !== '', function (Builder $q) use ($search) {
                $term = trim($search);
                $q->where(function (Builder $sub) use ($term) {
                    $sub->where('id', 'like', "%{$term}%")
                        ->orWhere('display_id', 'like', "%{$term}%")
                        ->orWhereHas('customer', function (Builder $c) use ($term) {
                            $c->where('f_name', 'like', "%{$term}%")
                                ->orWhere('l_name', 'like', "%{$term}%")
                                ->orWhere('phone', 'like', "%{$term}%");
                        });
                });
            })
            ->orderByDesc('id');
    }

    /**
     * Handle offline payment review queue action: verify = 'yes' | 'switched_to_cod' | 'no'.
     *
     * @return array{ok: bool, status: int, message: string, order?: Order}
     */
    public function verifyOfflinePayment(Order $order, string $verify, ?string $note = null): array
    {
        if (! in_array($verify, ['yes', 'switched_to_cod', 'no'], true)) {
            return ['ok' => false, 'status' => 422, 'message' => 'Invalid verification action.'];
        }

        $order->loadMissing(['offlinePayment', 'store', 'orderPayments']);

        return DB::transaction(function () use ($order, $verify, $note): array {
            if ($verify === 'yes') {
                $info = json_decode((string) $order->offlinePayment?->payment_info, true);
                $methodName = is_array($info) && ! empty($info['method_name'])
                    ? (string) $info['method_name']
                    : 'offline_payment';

                OfflinePayments::query()
                    ->where('order_id', $order->id)
                    ->update(['status' => 'verified', 'note' => $note]);

                if ($order->payment_method === 'partial_payment') {
                    OrderPayment::query()
                        ->where('order_id', $order->id)
                        ->where('payment_status', 'unpaid')
                        ->update([
                            'payment_method' => $methodName,
                            'payment_status' => 'paid',
                        ]);
                }

                $order->payment_status = 'paid';
                $order->order_status = 'confirmed';
                $order->confirmed = now();
                $order->payment_method = $methodName;
                $order->save();

                $this->consumeSubscriptionOrder($order->store);

                return [
                    'ok' => true,
                    'status' => 200,
                    'message' => 'Offline payment verified and order confirmed.',
                    'order' => $order->fresh(['offlinePayment', 'orderPayments']),
                ];
            }

            if ($verify === 'switched_to_cod') {
                OfflinePayments::query()->where('order_id', $order->id)->delete();

                if ($order->payment_method === 'partial_payment') {
                    OrderPayment::query()
                        ->where('order_id', $order->id)
                        ->where('payment_status', 'unpaid')
                        ->update(['payment_method' => 'cash_on_delivery']);
                }

                $order->payment_method = 'cash_on_delivery';
                $order->save();

                $this->consumeSubscriptionOrder($order->store);

                return [
                    'ok' => true,
                    'status' => 200,
                    'message' => 'Order switched to Cash on Delivery.',
                    'order' => $order->fresh(['offlinePayment', 'orderPayments']),
                ];
            }

            OfflinePayments::query()
                ->where('order_id', $order->id)
                ->update([
                    'status' => 'denied',
                    'note' => $note,
                ]);

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Offline payment denied.',
                'order' => $order->fresh(['offlinePayment']),
            ];
        });
    }

    public function consumeSubscriptionOrder(?Store $store): void
    {
        if (! $store || $store->store_business_model !== 'subscription') {
            return;
        }

        $sub = StoreSubscription::query()
            ->where('store_id', $store->id)
            ->where('status', 1)
            ->latest('id')
            ->first();

        if ($sub && $sub->max_order !== 'unlimited' && is_numeric($sub->max_order) && (int) $sub->max_order > 0) {
            $sub->max_order = (string) ((int) $sub->max_order - 1);
            $sub->save();
        }
    }
}
