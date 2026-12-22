<?php

namespace App\Services\Order;

use App\Models\BusinessSetting;
use App\Models\Order;
use App\Models\OrderPayment;
use App\Models\Refund;
use App\Models\StoreSubscription;
use Illuminate\Support\Facades\DB;

class RefundService
{
    public function __construct(private readonly OrderTransactionService $transactionService)
    {
    }

    public function create(Order $order, array $data = []): Refund
    {
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));

        $refundAmount = round(
            max(0.0, (float) $order->order_amount - (float) $order->delivery_charge - (float) $order->delivery_type_charge - (float) $order->dm_tips),
            $precision
        );

        return DB::transaction(function () use ($order, $data, $refundAmount): Refund {
            $refund = Refund::query()->create([
                'order_id' => $order->id,
                'user_id' => (int) ($order->user_id ?? 0),
                'order_status' => $order->order_status,
                'image' => isset($data['image']) ? (is_string($data['image']) ? $data['image'] : json_encode($data['image'])) : null,
                'customer_reason' => $data['customer_reason'] ?? null,
                'customer_note' => $data['customer_note'] ?? null,
                'refund_amount' => $refundAmount,
                'refund_status' => 'pending',
                'refund_method' => $data['refund_method'] ?? 'wallet',
            ]);

            $order->order_status = 'refund_requested';
            $order->refund_requested = now();
            $order->save();

            return $refund;
        });
    }

    /**
     * Post-delivery refund approval: withholds delivery_charge, delivery_type_charge, dm_tips,
     * additional_charge, and extra_packaging_amount; reverses OrderTransaction; credits customer wallet
     * when wallet_add_refund == 1 and wallet_status == 1.
     */
    public function approveRefund(Order|Refund $target, array $data = []): array
    {
        $refundRow = $target instanceof Refund ? $target : Refund::query()->where('order_id', $target->id)->first();
        $order = $target instanceof Order ? $target : Order::query()->find($target->order_id);

        if (! $order) {
            return ['ok' => false, 'status' => 404, 'message' => 'Order not found for refund.'];
        }

        if ((int) BusinessSetting::getValue('refund_active_status', 1) !== 1) {
            return ['ok' => false, 'status' => 422, 'message' => 'Refund option is disabled in settings.'];
        }

        if ($order->order_status === 'refunded') {
            return ['ok' => false, 'status' => 422, 'message' => 'Order has already been refunded.'];
        }

        if ($order->payment_status === 'unpaid') {
            return ['ok' => false, 'status' => 422, 'message' => 'Cannot refund an unpaid COD order.'];
        }

        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));

        $refundable = (float) $order->order_amount
            - (float) $order->delivery_charge
            - (float) $order->delivery_type_charge
            - (float) $order->dm_tips
            - (float) $order->additional_charge
            - (float) $order->extra_packaging_amount;

        $hasCodPayment = OrderPayment::query()
            ->where('order_id', $order->id)
            ->where('payment_method', 'cash_on_delivery')
            ->exists();

        if ($hasCodPayment) {
            $refundable -= (float) $order->partially_paid_amount;
        }

        $refundAmount = round(max(0.0, $refundable), $precision);

        return DB::transaction(function () use ($order, $refundRow, $data, $refundAmount): array {
            $order->loadMissing(['store', 'delivery_man', 'transaction']);

            if ($order->delivered !== null || $order->transaction !== null) {
                $reversed = $this->transactionService->refundOrderTransaction($order);
                if (! $reversed) {
                    return ['ok' => false, 'status' => 422, 'message' => 'Failed to reverse order transaction for refund.'];
                }
            }

            $walletStatus = (int) BusinessSetting::getValue('wallet_status', 0) === 1;
            $walletAddRefund = (int) BusinessSetting::getValue('wallet_add_refund', 0) === 1;
            $refundMethod = $data['refund_method'] ?? 'manual';

            if ($order->payment_status === 'paid' && $walletStatus && $walletAddRefund && ! $order->is_guest && $order->user_id && $refundAmount > 0) {
                $this->transactionService->creditCustomerWallet(
                    (int) $order->user_id,
                    $refundAmount,
                    'order_refund',
                    (string) $order->id
                );
                $refundMethod = 'wallet';
            }

            $refundAttributes = [
                'order_status' => 'refunded',
                'admin_note' => $data['admin_note'] ?? $refundRow?->admin_note,
                'refund_status' => 'approved',
                'refund_method' => $refundMethod,
                'refund_amount' => $refundAmount,
            ];

            if ($refundRow) {
                $refundRow->update($refundAttributes);
            } else {
                $refundRow = Refund::query()->create(array_merge($refundAttributes, [
                    'order_id' => $order->id,
                    'user_id' => (int) ($order->user_id ?? 0),
                ]));
            }

            $order->order_status = 'refunded';
            $order->refunded = now();
            $order->save();

            if ($order->store_id) {
                $sub = StoreSubscription::query()
                    ->where('store_id', $order->store_id)
                    ->where('status', 1)
                    ->latest('id')
                    ->first();

                if ($sub && $sub->max_order !== 'unlimited' && is_numeric($sub->max_order)) {
                    $sub->max_order = (string) ((int) $sub->max_order + 1);
                    $sub->save();
                }
            }

            if ($order->delivery_man) {
                $dm = $order->delivery_man;
                $dm->current_orders = max(0, (int) $dm->current_orders - 1);
                $dm->save();
            }

            return [
                'ok' => true,
                'status' => 200,
                'message' => $refundMethod === 'wallet'
                    ? 'Refund approved and credited to customer wallet.'
                    : 'Refund approved for manual settlement.',
                'refund_amount' => $refundAmount,
                'refund_method' => $refundMethod,
                'refund' => $refundRow->fresh(),
                'order' => $order->fresh(['refund', 'transaction']),
            ];
        });
    }

    public function rejectRefund(Order|Refund $target, ?string $adminNote = null): array
    {
        $refundRow = $target instanceof Refund ? $target : Refund::query()->where('order_id', $target->id)->first();
        $order = $target instanceof Order ? $target : Order::query()->find($target->order_id);

        if (! $order) {
            return ['ok' => false, 'status' => 404, 'message' => 'Order not found for refund rejection.'];
        }

        if ($order->order_status === 'refunded') {
            return ['ok' => false, 'status' => 422, 'message' => 'Cannot reject an already refunded order.'];
        }

        return DB::transaction(function () use ($order, $refundRow, $adminNote): array {
            if ($refundRow) {
                $refundRow->update([
                    'order_status' => 'refund_request_canceled',
                    'admin_note' => $adminNote,
                    'refund_status' => 'rejected',
                    'refund_method' => 'canceled',
                ]);
            } else {
                $refundRow = Refund::query()->create([
                    'order_id' => $order->id,
                    'user_id' => (int) ($order->user_id ?? 0),
                    'order_status' => 'refund_request_canceled',
                    'admin_note' => $adminNote,
                    'refund_amount' => 0.0,
                    'refund_status' => 'rejected',
                    'refund_method' => 'canceled',
                ]);
            }

            $order->order_status = 'refund_request_canceled';
            $order->refund_request_canceled = now();
            $order->save();

            return [
                'ok' => true,
                'status' => 200,
                'message' => 'Refund request rejected.',
                'refund' => $refundRow->fresh(),
                'order' => $order->fresh(['refund']),
            ];
        });
    }

    public function updateForOrder(int $orderId, array $data): void
    {
        Refund::query()->where('order_id', $orderId)->update($data);
    }

    public function toggleRefundMode(): bool
    {
        $current = (int) BusinessSetting::getValue('refund_active_status', 1);
        $next = $current === 1 ? 0 : 1;
        BusinessSetting::setValue('refund_active_status', (string) $next);

        return $next === 1;
    }
}
