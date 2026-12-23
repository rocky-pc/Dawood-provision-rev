<?php

namespace App\Services\Promotion;

use App\Models\Bundle;
use App\Models\Discount;
use App\Models\FlashSale;
use App\Models\FlashSaleItem;
use App\Models\HappyHour;
use App\Models\HappyHourDate;
use App\Models\HappyHourStore;
use App\Models\Item;
use App\Models\Store;
use Carbon\Carbon;
use Carbon\CarbonInterface;

/**
 * Resolves store-wide and line-level promotion discounts.
 *
 * Precedence:
 *   flash_sale > happy_hour > store_discount > item_discount
 *
 * Special line rules:
 *   - BOGO lines: frozen prices, 'get' lines priced 0, 100% vendor-borne, skips standing store_discount.
 *   - Bundle lines: skips standing store_discount; applies Bundle % first, then Happy Hour % on remainder.
 *   - Happy Hour: outranks store_discount (no stacking), 100% vendor-borne.
 */
class StoreDiscountResolver
{
    /**
     * Resolve either the store-wide active discount (when called with only $store)
     * or the winning line-level discount following full precedence.
     */
    public function resolve(
        ?Store $store,
        ?Item $item = null,
        ?float $price = null,
        bool $isBogo = false,
        ?Bundle $bundle = null,
        ?CarbonInterface $at = null,
    ): ?array {
        $now = $at ? Carbon::instance($at) : now();

        // Store-wide lookup (no item / bundle / BOGO context)
        if ($item === null && $bundle === null && ! $isBogo) {
            if (! $store) {
                return null;
            }

            if ($happyHour = $this->runningHappyHour($store, $now)) {
                return [
                    'discount' => (float) $happyHour->discount,
                    'min_purchase' => (float) ($happyHour->min_order_amount ?? 0),
                    'max_discount' => null,
                    'source' => 'happy_hour',
                    'happy_hour_id' => (int) $happyHour->id,
                ];
            }

            return $this->vendorDiscount($store, $now);
        }

        $digits = (int) config('round_up_to_digit', 2);
        $basePrice = $price ?? (float) ($bundle?->base_price ?? $item?->price ?? 0.0);

        // 1. Flash Sale (highest precedence on plain items)
        if ($item !== null && ! $isBogo && $bundle === null) {
            $flash = $this->runningFlashSale($item->id, $now);
            if ($flash !== null) {
                /** @var FlashSale $sale */
                $sale = $flash['sale'];
                /** @var FlashSaleItem $saleItem */
                $saleItem = $flash['item'];

                $discountAmount = $this->computeAmount(
                    $basePrice,
                    (float) $saleItem->discount,
                    (string) $saleItem->discount_type,
                    null,
                    $digits,
                );

                return [
                    'source' => 'flash_sale',
                    'discount_type' => 'flash_sale',
                    'discount' => (float) $saleItem->discount,
                    'discount_amount' => $discountAmount,
                    'final_price' => max(0.0, round($basePrice - $discountAmount, $digits)),
                    'admin_discount_amount' => round(($discountAmount * (float) $sale->admin_discount_percentage) / 100, $digits),
                    'vendor_discount_amount' => round(($discountAmount * (float) $sale->vendor_discount_percentage) / 100, $digits),
                    'bearer' => 'split',
                    'flash_sale_id' => (int) $sale->id,
                    'happy_hour_id' => null,
                    'min_purchase' => 0.0,
                    'max_discount' => null,
                ];
            }
        }

        // 2. BOGO lines: skip standing store_discount (and happy_hour / item_discount)
        if ($isBogo) {
            return [
                'source' => 'bogo',
                'discount_type' => 'bogo',
                'discount' => 0.0,
                'discount_amount' => 0.0,
                'final_price' => round($basePrice, $digits),
                'bearer' => 'vendor',
                'happy_hour_id' => null,
                'skipped_store_discount' => true,
            ];
        }

        // 3. Bundle lines: skip standing store_discount; apply Bundle % first, then Happy Hour on remainder
        if ($bundle !== null) {
            return $this->calculateBundleDiscount($bundle, $basePrice, $store, $now);
        }

        // 4. Happy Hour (outranks standing store_discount and item_discount)
        if ($store && ($happyHour = $this->runningHappyHour($store, $now))) {
            $discountAmount = $this->computeAmount($basePrice, (float) $happyHour->discount, 'percent', null, $digits);

            return [
                'source' => 'happy_hour',
                'discount_type' => 'happy_hour',
                'discount' => (float) $happyHour->discount,
                'discount_amount' => $discountAmount,
                'final_price' => max(0.0, round($basePrice - $discountAmount, $digits)),
                'min_purchase' => (float) ($happyHour->min_order_amount ?? 0),
                'max_discount' => null,
                'bearer' => 'vendor',
                'happy_hour_id' => (int) $happyHour->id,
            ];
        }

        // 5. Standing Store Discount
        if ($store && ($storeDiscount = $this->vendorDiscount($store, $now))) {
            $discountAmount = $this->computeAmount(
                $basePrice,
                (float) $storeDiscount['discount'],
                (string) ($storeDiscount['discount_type'] ?? 'percentage'),
                $storeDiscount['max_discount'],
                $digits,
            );

            return [
                'source' => 'store_discount',
                'discount_type' => 'store_discount',
                'discount' => (float) $storeDiscount['discount'],
                'discount_amount' => $discountAmount,
                'final_price' => max(0.0, round($basePrice - $discountAmount, $digits)),
                'min_purchase' => (float) $storeDiscount['min_purchase'],
                'max_discount' => $storeDiscount['max_discount'],
                'bearer' => 'admin',
                'happy_hour_id' => null,
            ];
        }

        // 6. Item-level Discount
        if ($item !== null && (float) $item->discount > 0) {
            $discountAmount = $this->computeAmount(
                $basePrice,
                (float) $item->discount,
                (string) ($item->discount_type ?? 'percent'),
                null,
                $digits,
            );

            return [
                'source' => 'item_discount',
                'discount_type' => 'item_discount',
                'discount' => (float) $item->discount,
                'discount_amount' => $discountAmount,
                'final_price' => max(0.0, round($basePrice - $discountAmount, $digits)),
                'min_purchase' => 0.0,
                'max_discount' => null,
                'bearer' => 'vendor',
                'happy_hour_id' => null,
            ];
        }

        return [
            'source' => 'none',
            'discount_type' => 'none',
            'discount' => 0.0,
            'discount_amount' => 0.0,
            'final_price' => round($basePrice, $digits),
            'bearer' => 'none',
            'happy_hour_id' => null,
        ];
    }

    /**
     * Bundle pricing: applies Bundle % first, then Happy Hour % on remainder, skipping store_discount.
     */
    public function calculateBundleDiscount(
        Bundle $bundle,
        float $basePrice,
        ?Store $store = null,
        ?CarbonInterface $at = null,
    ): array {
        $now = $at ? Carbon::instance($at) : now();
        $digits = (int) config('round_up_to_digit', 2);

        $bundleDiscount = min(
            $basePrice,
            max(0.0, round(($basePrice * (float) $bundle->discount_percentage) / 100, $digits)),
        );
        $afterBundle = max(0.0, round($basePrice - $bundleDiscount, $digits));

        $happyHour = $store ? $this->runningHappyHour($store, $now) : null;
        $happyHourDiscount = $happyHour
            ? min($afterBundle, max(0.0, round(($afterBundle * (float) $happyHour->discount) / 100, $digits)))
            : 0.0;

        $totalDiscount = round($bundleDiscount + $happyHourDiscount, $digits);

        return [
            'source' => $happyHourDiscount > 0 ? 'bundle+happy_hour' : 'bundle',
            'discount_type' => 'bundle',
            'discount' => (float) $bundle->discount_percentage,
            'bundle_discount_amount' => $bundleDiscount,
            'happy_hour_discount_amount' => $happyHourDiscount,
            'discount_amount' => $totalDiscount,
            'final_price' => max(0.0, round($basePrice - $totalDiscount, $digits)),
            'bearer' => 'vendor',
            'happy_hour_id' => $happyHour ? (int) $happyHour->id : null,
            'skipped_store_discount' => true,
        ];
    }

    /**
     * The vendor's standing discount, if currently live.
     */
    public function vendorDiscount(?Store $store, ?CarbonInterface $at = null): ?array
    {
        if (! $store) {
            return null;
        }

        $discount = Discount::query()
            ->where('store_id', $store->id)
            ->orderByDesc('id')
            ->first();

        if (! $discount) {
            return null;
        }

        $now = $at ? Carbon::instance($at) : now();
        $today = $now->toDateString();
        $time = $now->format('H:i:s');

        if ($discount->start_date && Carbon::parse($discount->start_date)->toDateString() > $today) {
            return null;
        }
        if ($discount->end_date && Carbon::parse($discount->end_date)->toDateString() < $today) {
            return null;
        }
        if ($discount->start_time && Carbon::parse($discount->start_time)->format('H:i:s') > $time) {
            return null;
        }
        if ($discount->end_time && Carbon::parse($discount->end_time)->format('H:i:s') < $time) {
            return null;
        }

        return [
            'discount' => (float) $discount->discount,
            'discount_type' => (string) ($discount->discount_type ?? 'percentage'),
            'min_purchase' => (float) $discount->min_purchase,
            'max_discount' => (float) $discount->max_discount,
            'source' => 'store_discount',
            'happy_hour_id' => null,
        ];
    }

    /**
     * Find the currently running approved Happy Hour for a store.
     */
    public function runningHappyHour(Store $store, ?CarbonInterface $at = null): ?HappyHour
    {
        $now = $at ? Carbon::instance($at) : now();

        $happyHourIds = HappyHourStore::query()
            ->where('store_id', $store->id)
            ->where('status', 'approved')
            ->pluck('happy_hour_id');

        if ($happyHourIds->isEmpty()) {
            return null;
        }

        $happyHours = HappyHour::query()
            ->whereIn('id', $happyHourIds)
            ->where('status', true)
            ->orderByDesc('discount')
            ->get();

        foreach ($happyHours as $happyHour) {
            if ($this->isHappyHourRunningAt($happyHour, $now)) {
                return $happyHour;
            }
        }

        return null;
    }

    public function bearerFor(?array $resolved): string
    {
        return ($resolved['source'] ?? null) === 'happy_hour' ? 'vendor' : 'admin';
    }

    public function labelFor(?array $resolved, string $fallback): string
    {
        return $resolved['source'] ?? $fallback;
    }

    private function isHappyHourRunningAt(HappyHour $happyHour, CarbonInterface $now): bool
    {
        $today = $now->toDateString();
        $time = $now->format('H:i:s');

        if ($happyHour->is_permanent && $happyHour->duration_type === 'weekly') {
            $days = array_map('strtolower', $happyHour->weekly_days ?? []);
            $dayFull = strtolower($now->format('l'));
            $dayShort = strtolower($now->format('D'));

            if (! in_array($dayFull, $days, true) && ! in_array($dayShort, $days, true)) {
                return false;
            }

            $startTime = $happyHour->start_time ? Carbon::parse($happyHour->start_time)->format('H:i:s') : '00:00:00';
            $endTime = $happyHour->end_time ? Carbon::parse($happyHour->end_time)->format('H:i:s') : '23:59:59';

            return $startTime <= $time && $endTime >= $time;
        }

        if ($happyHour->is_permanent && $happyHour->duration_type === 'daily') {
            $startTime = $happyHour->start_time ? Carbon::parse($happyHour->start_time)->format('H:i:s') : '00:00:00';
            $endTime = $happyHour->end_time ? Carbon::parse($happyHour->end_time)->format('H:i:s') : '23:59:59';

            return $startTime <= $time && $endTime >= $time;
        }

        $dates = HappyHourDate::query()
            ->where('happy_hour_id', $happyHour->id)
            ->where('status', true)
            ->whereDate('applicable_date', $today)
            ->get();

        foreach ($dates as $dateRow) {
            $startTime = Carbon::parse($dateRow->start_time)->format('H:i:s');
            $endTime = Carbon::parse($dateRow->end_time)->format('H:i:s');
            if ($startTime <= $time && $endTime >= $time) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array{sale: FlashSale, item: FlashSaleItem}|null
     */
    private function runningFlashSale(int $itemId, CarbonInterface $now): ?array
    {
        $saleItems = FlashSaleItem::query()
            ->where('item_id', $itemId)
            ->where('status', true)
            ->where('available_stock', '>', 0)
            ->orderByDesc('id')
            ->get();

        foreach ($saleItems as $saleItem) {
            $sale = FlashSale::query()
                ->where('id', $saleItem->flash_sale_id)
                ->where('is_publish', true)
                ->first();

            if (! $sale) {
                continue;
            }

            if ($sale->start_date && $sale->start_date->gt($now)) {
                continue;
            }
            if ($sale->end_date && $sale->end_date->lt($now)) {
                continue;
            }

            return ['sale' => $sale, 'item' => $saleItem];
        }

        return null;
    }

    private function computeAmount(
        float $basePrice,
        float $discount,
        string $discountType,
        ?float $maxDiscount,
        int $digits,
    ): float {
        if ($basePrice <= 0 || $discount <= 0) {
            return 0.0;
        }

        $isPercent = in_array(strtolower($discountType), ['percent', 'percentage'], true);
        $amount = $isPercent
            ? ($basePrice * $discount) / 100
            : $discount;

        if ($isPercent && $maxDiscount !== null && $maxDiscount > 0) {
            $amount = min($amount, $maxDiscount);
        }

        return min($basePrice, max(0.0, round($amount, $digits)));
    }
}
