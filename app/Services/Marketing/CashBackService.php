<?php

namespace App\Services\Marketing;

use App\Models\CashBack;
use App\Models\CashBackHistory;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Evaluates active CashBack offers for a customer purchase and picks the highest
 * payout between capped percentage offers and flat amount offers.
 */
class CashBackService
{
    public function calculateForCustomer(
        float|int|string $amount,
        int|string|null $customerId,
        ?string $type = null,
        ?CarbonInterface $at = null,
    ): array {
        $empty = [
            'calculated_amount' => 0.0,
            'cashback_amount' => 0.0,
            'cashback_type' => '',
            'min_purchase' => 0.0,
            'max_discount' => 0.0,
            'id' => 0,
        ];

        $orderAmount = (float) $amount;
        if ($orderAmount <= 0) {
            return $empty;
        }

        $now = $at ? Carbon::instance($at) : now();
        $today = $now->toDateString();
        $digits = (int) config('round_up_to_digit', 2);

        $offers = CashBack::query()
            ->where('status', true)
            ->when($type === 'service', fn ($q) => $q->where('is_service', true))
            ->when($type === 'rental', fn ($q) => $q->where('is_rental', true))
            ->when($type === null, fn ($q) => $q->where('is_rental', false)->where('is_service', false))
            ->where('min_purchase', '<=', $orderAmount)
            ->where(function ($q) use ($today): void {
                $q->whereNull('start_date')->orWhereDate('start_date', '<=', $today);
            })
            ->where(function ($q) use ($today): void {
                $q->whereNull('end_date')->orWhereDate('end_date', '>=', $today);
            })
            ->get();

        if ($offers->isEmpty()) {
            return $empty;
        }

        $usageCounts = is_numeric($customerId)
            ? CashBackHistory::query()
                ->where('user_id', (int) $customerId)
                ->whereIn('cash_back_id', $offers->pluck('id'))
                ->selectRaw('cash_back_id, COUNT(*) as total')
                ->groupBy('cash_back_id')
                ->pluck('total', 'cash_back_id')
            : collect();

        $bestPercentBonus = 0.0;
        $bestPercentOffer = null;
        $bestAmountBonus = 0.0;
        $bestAmountOffer = null;

        foreach ($offers as $offer) {
            if (! $this->matchesCustomer($offer->customer_id, $customerId)) {
                continue;
            }

            if (is_numeric($customerId)) {
                $used = (int) ($usageCounts[$offer->id] ?? 0);
                if ($used >= (int) $offer->same_user_limit) {
                    continue;
                }
            }

            if ($offer->cashback_type === 'percentage') {
                $bonus = ($orderAmount * (float) $offer->cashback_amount) / 100;
                if ((float) $offer->max_discount > 0 && $bonus > (float) $offer->max_discount) {
                    $bonus = (float) $offer->max_discount;
                }
                $bonus = round($bonus, $digits);

                if ($bonus > $bestPercentBonus) {
                    $bestPercentBonus = $bonus;
                    $bestPercentOffer = $offer;
                }
            } elseif ($offer->cashback_type === 'amount') {
                $bonus = round((float) $offer->cashback_amount, $digits);

                if ($bonus > $bestAmountBonus) {
                    $bestAmountBonus = $bonus;
                    $bestAmountOffer = $offer;
                }
            }
        }

        $winningAmount = max($bestPercentBonus, $bestAmountBonus);
        if ($winningAmount <= 0) {
            return $empty;
        }

        $winner = $bestPercentBonus >= $bestAmountBonus ? $bestPercentOffer : $bestAmountOffer;

        if (! $winner) {
            return $empty;
        }

        return [
            'calculated_amount' => (float) $winningAmount,
            'cashback_amount' => (float) $winner->cashback_amount,
            'cashback_type' => (string) $winner->cashback_type,
            'min_purchase' => (float) $winner->min_purchase,
            'max_discount' => (float) $winner->max_discount,
            'id' => (int) $winner->id,
        ];
    }

    public function recordUsage(int $cashBackId, int $userId, int $orderId, array $calculated): CashBackHistory
    {
        $history = CashBackHistory::query()->create([
            'cash_back_id' => $cashBackId,
            'order_id' => $orderId,
            'user_id' => $userId,
            'cashback_type' => (string) ($calculated['cashback_type'] ?? ''),
            'calculated_amount' => (float) ($calculated['calculated_amount'] ?? 0),
            'cashback_amount' => (float) ($calculated['cashback_amount'] ?? 0),
            'min_purchase' => (float) ($calculated['min_purchase'] ?? 0),
            'max_discount' => (float) ($calculated['max_discount'] ?? 0),
        ]);

        CashBack::query()->whereKey($cashBackId)->increment('total_used');

        return $history;
    }

    private function matchesCustomer(?string $rawCustomerIds, int|string|null $customerId): bool
    {
        if (! $rawCustomerIds) {
            return true;
        }

        $decoded = json_decode($rawCustomerIds, true);
        if (! is_array($decoded) || $decoded === []) {
            return true;
        }

        $normalized = array_map(static fn ($v) => (string) $v, $decoded);

        if (in_array('all', $normalized, true)) {
            return true;
        }

        if ($customerId === null || $customerId === '') {
            return false;
        }

        return in_array((string) $customerId, $normalized, true);
    }
}
