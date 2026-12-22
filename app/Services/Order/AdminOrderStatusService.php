<?php

namespace App\Services\Order;

use App\Models\BusinessSetting;
use App\Models\Item;
use App\Models\Order;
use App\Models\OrderPayment;
use App\Models\ParcelCategory;
use App\Models\StoreSubscription;
use App\Services\Item\VariationService;
use Illuminate\Support\Facades\DB;

class AdminOrderStatusService
{
    public const VALID_STATUSES = [
        'pending',
        'accepted',
        'confirmed',
        'processing',
        'handover',
        'picked_up',
        'out_for_delivery',
        'delivered',
        'canceled',
        'failed',
        'refund_requested',
        'refunded',
        'refund_request_canceled',
    ];

    public function __construct(
        private readonly OrderTransactionService $transactionService,
        private readonly RefundService $refundService,
        private readonly VariationService $variationService,
    ) {
    }

    /**
     * Transition an order status from the Admin panel with full state-machine guards & side effects.
     *
     * @param  array{order_status?: mixed, reason?: mixed, note?: mixed, refund_method?: mixed, admin_note?: mixed, processing_time?: mixed, canceled_by?: mixed}  $input
     * @param  callable(string, string): void|null  $notify
     * @return array{ok: bool, status: int, message: string, order?: Order}
     */
    public function change(?Order $order, array $input, ?callable $notify = null): array
    {
        $emit = function (string $type, string $message, int $httpStatus, ?Order $updated = null) use ($notify): array {
            if ($notify !== null) {
                $notify($type, $message);
            }

            $result = [
                'ok' => $type === 'success' || $type === 'info',
                'status' => $httpStatus,
                'message' => $message,
            ];

            if ($updated !== null) {
                $result['order'] = $updated;
            }

            return $result;
        };

        $rawStatus = (string) ($input['order_status'] ?? '');
        $status = $rawStatus === 'out_for_delivery' ? 'picked_up' : $rawStatus;

        if (! $order || (! $order->store_id && $order->order_type !== 'parcel')) {
            return $emit('warning', 'You cannot change the status of this order.', 400);
        }

        if ($status === '' || ! in_array($rawStatus, self::VALID_STATUSES, true)) {
            return $emit('warning', 'Invalid target order status.', 422);
        }

        if ($order->order_status === 'refunded') {
            return $emit('warning', 'Cannot change status of a refunded order.', 422);
        }

        if ($order->repeatLockBlocks($status)) {
            return $emit('warning', 'Previous scheduled repeat order must be completed before advancing this order.', 422);
        }

        if ($order->order_status === 'refund_requested' && (int) BusinessSetting::getValue('refund_active_status', 1) !== 1) {
            return $emit('warning', 'Refund option is not active in settings.', 422);
        }

        if ($status === 'picked_up' && ! $order->delivery_man_id) {
            return $emit('warning', 'Please assign a deliveryman first.', 422);
        }

        if ($status === 'delivered' && empty($order->transaction_reference) && ! in_array($order->payment_method, ['cash_on_delivery', 'wallet'], true)) {
            return $emit('warning', 'Add payment transaction reference before marking delivered.', 422);
        }

        if ($status === 'refunded') {
            $refundResult = $this->refundService->approveRefund($order, $input);

            return $emit(
                $refundResult['ok'] ? 'success' : 'warning',
                $refundResult['message'],
                $refundResult['status'],
                $refundResult['order'] ?? null
            );
        }

        if ($status === 'canceled') {
            if (in_array($order->order_status, ['delivered', 'canceled', 'refund_requested', 'refunded'], true)) {
                return $emit('warning', 'You cannot cancel a completed or already canceled order.', 422);
            }

            return DB::transaction(function () use ($order, $input, $emit): array {
                $order->loadMissing(['details.item', 'module', 'store', 'delivery_man']);

                $order->cancellation_reason = isset($input['reason']) ? (string) $input['reason'] : $order->cancellation_reason;
                $order->cancellation_note = isset($input['note']) ? (string) $input['note'] : $order->cancellation_note;
                $order->canceled_by = (string) ($input['canceled_by'] ?? 'admin');
                $order->order_status = 'canceled';
                $order->canceled = now();
                $order->save();

                $this->restoreSubscriptionQuota($order->store_id);

                $moduleType = $order->module?->module_type ?? 'grocery';
                $hasStock = (bool) config("module.{$moduleType}.stock", false);
                $hasFlash = ((float) $order->flash_admin_discount_amount > 0) || ((float) $order->flash_store_discount_amount > 0);

                if ($hasStock || $hasFlash) {
                    foreach ($order->details as $detail) {
                        $item = $detail->item ?? ($detail->item_id ? Item::query()->find($detail->item_id) : null);
                        if (! $item) {
                            continue;
                        }
                        $variant = json_decode((string) $detail->variation, true);
                        $variantType = is_array($variant) && ! empty($variant[0]['type']) ? (string) $variant[0]['type'] : null;

                        if ($hasStock) {
                            $this->variationService->adjustStock($item, -((int) $detail->quantity), $variantType);
                        }
                    }
                }

                if ($order->delivery_man) {
                    $dm = $order->delivery_man;
                    $dm->current_orders = max(0, (int) $dm->current_orders - 1);
                    $dm->save();
                }

                if (! $order->is_guest) {
                    $this->transactionService->refundBeforeDelivered($order);
                }

                return $emit('success', 'Order canceled successfully.', 200, $order->fresh());
            });
        }

        if ($status === 'delivered') {
            return DB::transaction(function () use ($order, $input, $emit): array {
                $order->loadMissing(['details.item', 'delivery_man', 'customer', 'store', 'transaction']);

                if (! $order->transaction) {
                    $unpaidMethod = OrderPayment::query()
                        ->where('order_id', $order->id)
                        ->where('payment_status', 'unpaid')
                        ->value('payment_method') ?? 'digital_payment';

                    if ($order->payment_method === 'cash_on_delivery' || $unpaidMethod === 'cash_on_delivery') {
                        if ($order->order_type === 'take_away') {
                            $receivedBy = 'store';
                        } elseif ($order->delivery_man_id) {
                            $receivedBy = 'deliveryman';
                        } else {
                            $receivedBy = false;
                        }
                    } else {
                        $receivedBy = 'admin';
                    }

                    $tx = $this->transactionService->createOrderTransaction($order, $receivedBy, null);
                    if (! $tx) {
                        return $emit('warning', 'Failed to create order transaction.', 500);
                    }
                } elseif ($order->delivery_man_id) {
                    $order->transaction->update(['delivery_man_id' => $order->delivery_man_id]);
                }

                $order->payment_status = 'paid';
                $order->order_status = 'delivered';
                $order->delivered = now();
                if (! empty($input['processing_time'])) {
                    $order->processing_time = (string) $input['processing_time'];
                }
                $order->save();

                OrderPayment::query()
                    ->where('order_id', $order->id)
                    ->where('payment_status', 'unpaid')
                    ->update([
                        'payment_status' => 'paid',
                        'payment_method' => $order->payment_method ?? 'cash_on_delivery',
                    ]);

                if ($order->delivery_man) {
                    $dm = $order->delivery_man;
                    $dm->order_count = (int) $dm->order_count + 1;
                    $dm->current_orders = max(0, (int) $dm->current_orders - 1);
                    $dm->save();
                }

                foreach ($order->details as $detail) {
                    if ($detail->item_id) {
                        Item::query()->whereKey($detail->item_id)->increment('order_count');
                    }
                }

                $order->customer?->increment('order_count');
                $order->store?->increment('order_count');

                if ($order->parcel_category_id) {
                    ParcelCategory::query()->whereKey($order->parcel_category_id)->increment('orders_count');
                }

                return $emit('success', 'Order marked as delivered.', 200, $order->fresh(['transaction', 'delivery_man']));
            });
        }

        // Standard non-terminal status transition (pending, confirmed, accepted, processing, handover, picked_up, failed, refund_requested, refund_request_canceled)
        $order->order_status = $status;
        if (! empty($input['processing_time'])) {
            $order->processing_time = (string) $input['processing_time'];
        }

        $timestampColumns = [
            'pending', 'accepted', 'confirmed', 'processing', 'handover',
            'picked_up', 'failed', 'refund_requested', 'refund_request_canceled',
        ];
        if (in_array($status, $timestampColumns, true)) {
            $order->{$status} = now();
        }

        $order->save();

        return $emit('success', 'Order status updated to ' . str_replace('_', ' ', $status) . '.', 200, $order->fresh());
    }

    private function restoreSubscriptionQuota(?int $storeId): void
    {
        if (! $storeId) {
            return;
        }

        $sub = StoreSubscription::query()
            ->where('store_id', $storeId)
            ->where('status', 1)
            ->latest('id')
            ->first();

        if ($sub && $sub->max_order !== 'unlimited' && is_numeric($sub->max_order)) {
            $sub->max_order = (string) ((int) $sub->max_order + 1);
            $sub->save();
        }
    }
}
