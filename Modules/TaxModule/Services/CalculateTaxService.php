<?php

namespace Modules\TaxModule\Services;

use App\Models\AddOn;
use App\Models\AddonCategory;
use App\Models\Category;
use App\Models\Item;
use App\Models\ItemCampaign;
use App\Models\ParcelCategory;
use App\Models\Store;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Modules\TaxModule\Models\OrderTax;
use Modules\TaxModule\Models\SystemTaxSetup;
use Modules\TaxModule\Models\Tax;
use Modules\TaxModule\Models\Taxable;
use Modules\TaxModule\Models\TaxAdditionalSetup;

class CalculateTaxService
{
    public static function getCalculatedTax(
        float $amount,
        array $productIds,
        string $taxPayer = 'vendor',
        bool $storeData = false,
        array $additionalCharges = [],
        array $addonIds = [],
        ?int $orderId = null,
        ?string $countryCode = null,
        ?int $storeId = null,
        ?string $taxTypeOverride = null,
    ): array {
        $systemTaxVat = self::findActiveSystemSetup($taxPayer, $countryCode);

        if (! $systemTaxVat || ! $systemTaxVat->is_active) {
            return self::emptyTaxResult();
        }

        if ($systemTaxVat->is_included) {
            return array_merge(self::emptyTaxResult(), ['include' => 1]);
        }

        $taxType = $taxTypeOverride ?? (string) $systemTaxVat->tax_type;
        $totalTaxAmount = 0.0;
        $orderTaxIds = [];

        $run = function () use (
            $systemTaxVat,
            $taxType,
            $amount,
            $productIds,
            $addonIds,
            $taxPayer,
            $storeData,
            $additionalCharges,
            $orderId,
            $countryCode,
            $storeId,
            &$totalTaxAmount,
            &$orderTaxIds
        ): array {
            $additionalDatas = self::processAdditionalCharges(
                $systemTaxVat,
                $additionalCharges,
                $taxPayer,
                $storeData,
                $orderId,
                $countryCode,
                $totalTaxAmount,
                $orderTaxIds,
                $storeId
            );

            $productWiseData = [];
            $addonWiseData = [];

            if (in_array($taxType, ['product_wise', 'category_wise', 'service_wise'], true)) {
                [$productWiseData, $addonWiseData] = self::processProductAndAddonTaxes(
                    $taxType,
                    $systemTaxVat,
                    $productIds,
                    $addonIds,
                    $taxPayer,
                    $storeData,
                    $orderId,
                    $countryCode,
                    $totalTaxAmount,
                    $orderTaxIds,
                    $storeId
                );

                return [
                    'include' => (int) $systemTaxVat->is_included,
                    'totalTaxPercent' => 0,
                    'totalTaxamount' => round($totalTaxAmount, 8),
                    'taxType' => $taxType,
                    'productWiseData' => $productWiseData,
                    'additionalDatas' => $additionalDatas,
                    'addonWiseData' => $addonWiseData,
                    'orderTaxIds' => $orderTaxIds,
                ];
            }

            $orderWiseData = self::calculateTax(
                systemTaxVat: $systemTaxVat,
                amount: $amount,
                taxIds: self::decodeTaxIds($systemTaxVat->tax_ids),
                taxPayer: $taxPayer,
                taxOn: 'basic',
                quantity: 1,
                storeId: $storeId,
                storeData: $storeData,
                orderId: $orderId,
                countryCode: $countryCode,
            );

            $orderWiseData['totalTaxamount'] = round($orderWiseData['totalTaxamount'] + $totalTaxAmount, 8);
            $orderWiseData['productWiseData'] = self::getProductwiseData($productIds, (bool) $systemTaxVat->is_included, (float) $orderWiseData['totalTaxPercent']);
            $orderWiseData['taxType'] = $taxType;
            $orderWiseData['additionalDatas'] = $additionalDatas;
            $orderWiseData['addonWiseData'] = $addonWiseData;
            $orderWiseData['orderTaxIds'] = array_merge($orderTaxIds, $orderWiseData['orderTaxIds']);

            return $orderWiseData;
        };

        return $storeData ? DB::transaction($run) : $run();
    }

    /**
     * Distribute order-level discounts pro-rata across product/addon lines before running tax calculation.
     *
     * @param  array<int, array<string, mixed>>  $lines
     */
    public static function calculateWithProRataDiscounts(
        array $lines,
        float $orderLevelDiscount = 0.0,
        array $additionalCharges = [],
        string $taxPayer = 'vendor',
        bool $storeData = false,
        ?int $orderId = null,
        ?string $countryCode = null,
        ?int $storeId = null,
        ?string $taxTypeOverride = null,
    ): array {
        $temp = [];
        $totalBase = 0.0;

        foreach ($lines as $line) {
            $qty = max(1, (int) ($line['quantity'] ?? 1));
            $price = (float) ($line['price'] ?? 0);
            $unitDiscount = (float) ($line['discount_on_item'] ?? 0);
            $baseFinal = max(0.0, ($price * $qty) - ($unitDiscount * $qty));

            $temp[] = array_merge($line, [
                'quantity' => $qty,
                'base_final' => $baseFinal,
            ]);
            $totalBase += $baseFinal;
        }

        $products = [];
        $addons = [];
        $netOrderSubtotal = 0.0;

        foreach ($temp as $entry) {
            $share = $totalBase > 0 ? ($entry['base_final'] / $totalBase) * max(0.0, $orderLevelDiscount) : 0.0;
            $afterDiscount = max(0.0, $entry['base_final'] - $share);
            $netOrderSubtotal += $afterDiscount;

            if (($entry['type'] ?? 'product') === 'addon') {
                $addons[] = [
                    'addon_id' => $entry['addon_id'] ?? $entry['id'],
                    'category_id' => $entry['category_id'] ?? null,
                    'quantity' => $entry['quantity'],
                    'after_discount_final_price' => $afterDiscount,
                ];
            } else {
                $products[] = [
                    'id' => $entry['id'] ?? $entry['item_id'],
                    'category_id' => $entry['category_id'] ?? null,
                    'quantity' => $entry['quantity'],
                    'after_discount_final_price' => $afterDiscount,
                    'is_campaign_item' => (bool) ($entry['is_campaign_item'] ?? false),
                ];
            }
        }

        return self::getCalculatedTax(
            amount: $netOrderSubtotal,
            productIds: $products,
            taxPayer: $taxPayer,
            storeData: $storeData,
            additionalCharges: $additionalCharges,
            addonIds: $addons,
            orderId: $orderId,
            countryCode: $countryCode,
            storeId: $storeId,
            taxTypeOverride: $taxTypeOverride,
        );
    }

    public static function updateOrderTaxData(int $orderId, array $orderTaxIds): bool
    {
        if ($orderTaxIds === []) {
            return false;
        }

        OrderTax::query()->whereIn('id', $orderTaxIds)->update(['order_id' => $orderId]);

        return true;
    }

    /**
     * @return array{taxAmount: float, originalAmount: float, totalAmount: float, taxRatePercent: float}
     */
    public static function getTaxAmount(float $amount, float $taxRatePercent, bool $isInclude = false): array
    {
        if ($amount > 0 && $taxRatePercent > 0) {
            $taxAmount = ($amount * $taxRatePercent) / (100 + ($isInclude ? $taxRatePercent : 0));
            $totalAmount = $isInclude ? ($amount - $taxAmount) : ($amount + $taxAmount);

            return [
                'taxAmount' => $taxAmount,
                'originalAmount' => $amount,
                'totalAmount' => $totalAmount,
                'taxRatePercent' => $taxRatePercent,
            ];
        }

        return [
            'taxAmount' => 0.0,
            'originalAmount' => $amount,
            'totalAmount' => $amount,
            'taxRatePercent' => $taxRatePercent,
        ];
    }

    public static function getProductwiseData(array $productIds, bool $isInclude, float $totalTaxPercent): array
    {
        $result = [];
        foreach ($productIds as $product) {
            $price = (float) ($product['after_discount_final_price'] ?? 0);
            $result[] = [
                'include' => $isInclude ? 1 : 0,
                'totalTaxPercent' => $totalTaxPercent,
                'totalTaxamount' => self::getTaxAmount($price, $totalTaxPercent, $isInclude)['taxAmount'],
                'orderTaxIds' => [],
                'product_id' => $product['id'] ?? null,
            ];
        }

        return $result;
    }

    public static function findActiveSystemSetup(string $taxPayer = 'vendor', ?string $countryCode = null): ?SystemTaxSetup
    {
        return SystemTaxSetup::query()
            ->when($countryCode !== null && $countryCode !== '', fn ($q) => $q->where('country_code', $countryCode))
            ->where('tax_payer', $taxPayer)
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->first();
    }

    /**
     * @return array<int, int>
     */
    public static function decodeTaxIds(mixed $raw): array
    {
        if (is_array($raw)) {
            return array_values(array_filter(array_map('intval', $raw)));
        }

        if (is_string($raw) && trim($raw) !== '') {
            $decoded = json_decode($raw, true);
            if (is_array($decoded)) {
                return array_values(array_filter(array_map('intval', $decoded)));
            }
        }

        return [];
    }

    protected static function calculateTax(
        SystemTaxSetup $systemTaxVat,
        float $amount,
        array $taxIds,
        string $taxPayer = 'vendor',
        string $taxOn = 'basic',
        int $quantity = 1,
        ?int $storeId = null,
        bool $storeData = false,
        ?int $orderId = null,
        ?string $countryCode = null,
        ?int $dataId = null,
        ?string $dataType = null,
    ): array {
        $rates = self::activeRates($taxIds);
        $totalTaxPercent = 0.0;
        $totalTaxAmount = 0.0;
        $orderTaxIds = [];
        $isIncluded = (bool) $systemTaxVat->is_included;

        foreach ($rates as $taxRate) {
            $taxData = self::getTaxAmount($amount, (float) $taxRate->tax_rate, $isIncluded);
            $totalTaxPercent += (float) $taxRate->tax_rate;
            $taxAmount = (float) $taxData['taxAmount'];
            $totalTaxAmount += $taxAmount;

            if ($storeData) {
                $orderTax = OrderTax::query()->create([
                    'tax_name' => $taxRate->name,
                    'tax_type' => $systemTaxVat->tax_type,
                    'tax_on' => $taxOn,
                    'tax_rate' => $taxRate->tax_rate,
                    'tax_amount' => $taxAmount,
                    'before_tax_amount' => $taxData['originalAmount'],
                    'after_tax_amount' => $taxData['totalAmount'],
                    'tax_payer' => $taxPayer,
                    'country_code' => $countryCode,
                    'order_id' => $orderId,
                    'order_type' => \App\Models\Order::class,
                    'tax_id' => $taxRate->id,
                    'system_tax_setup_id' => $systemTaxVat->id,
                    'taxable_id' => $dataId,
                    'taxable_type' => $dataType,
                    'store_id' => $storeId,
                    'store_type' => Store::class,
                    'quantity' => $quantity,
                ]);
                $orderTaxIds[] = $orderTax->id;
            }
        }

        return [
            'include' => $isIncluded ? 1 : 0,
            'totalTaxPercent' => $totalTaxPercent,
            'totalTaxamount' => $totalTaxAmount,
            'orderTaxIds' => $orderTaxIds,
        ];
    }

    private static function activeRates(array $taxIds): Collection
    {
        if ($taxIds === []) {
            return collect();
        }

        return Tax::query()
            ->whereIn('id', $taxIds)
            ->where('is_active', true)
            ->get(['id', 'name', 'tax_rate']);
    }

    private static function processAdditionalCharges(
        SystemTaxSetup $systemTaxVat,
        array $additionalCharges,
        string $taxPayer,
        bool $storeData,
        ?int $orderId,
        ?string $countryCode,
        float &$totalTaxAmount,
        array &$orderTaxIds,
        ?int $storeId,
    ): array {
        $results = [];
        if ($additionalCharges === []) {
            return $results;
        }

        $availableAdditions = TaxAdditionalSetup::query()
            ->where('system_tax_setup_id', $systemTaxVat->id)
            ->where('is_active', true)
            ->get(['name', 'tax_ids']);

        foreach ($availableAdditions as $additionalData) {
            $chargeName = $additionalData->name;
            if (! isset($additionalCharges[$chargeName])) {
                continue;
            }

            $taxOnAdd = self::calculateTax(
                systemTaxVat: $systemTaxVat,
                amount: (float) $additionalCharges[$chargeName],
                taxIds: self::decodeTaxIds($additionalData->tax_ids),
                taxPayer: $taxPayer,
                taxOn: $chargeName,
                quantity: 1,
                storeId: $storeId,
                storeData: $storeData,
                orderId: $orderId,
                countryCode: $countryCode,
            );

            $taxOnAdd['additionalData'] = $chargeName;
            $results[] = $taxOnAdd;
            $totalTaxAmount += (float) $taxOnAdd['totalTaxamount'];
            $orderTaxIds = array_merge($orderTaxIds, $taxOnAdd['orderTaxIds']);
        }

        return $results;
    }

    private static function processProductAndAddonTaxes(
        string $taxType,
        SystemTaxSetup $systemTaxVat,
        array $productIds,
        array $addonIds,
        string $taxPayer,
        bool $storeData,
        ?int $orderId,
        ?string $countryCode,
        float &$totalTaxAmount,
        array &$orderTaxIds,
        ?int $storeId,
    ): array {
        $productWiseData = [];
        $addonWiseData = [];

        $baseDataType = $systemTaxVat->tax_payer === 'parcel'
            ? ParcelCategory::class
            : ($taxType === 'product_wise' ? Item::class : Category::class);

        foreach ($productIds as $product) {
            $dataType = $baseDataType;
            if (! empty($product['is_campaign_item'])) {
                $dataType = $taxType === 'product_wise' ? ItemCampaign::class : Category::class;
            }

            $dataId = (int) ($taxType === 'product_wise' ? ($product['id'] ?? 0) : ($product['category_id'] ?? 0));
            $taxVatIds = Taxable::query()
                ->where('taxable_type', $dataType)
                ->where('taxable_id', $dataId)
                ->where('system_tax_setup_id', $systemTaxVat->id)
                ->pluck('tax_id')
                ->map(fn ($id) => (int) $id)
                ->all();

            $taxData = self::calculateTax(
                systemTaxVat: $systemTaxVat,
                amount: (float) ($product['after_discount_final_price'] ?? 0),
                taxIds: $taxVatIds,
                taxPayer: $taxPayer,
                taxOn: 'basic',
                quantity: (int) ($product['quantity'] ?? 1),
                storeId: $storeId,
                storeData: $storeData,
                orderId: $orderId,
                countryCode: $countryCode,
                dataId: $dataId,
                dataType: $dataType,
            );

            $taxData['product_id'] = $product['id'] ?? null;
            $productWiseData[] = $taxData;
            $totalTaxAmount += (float) $taxData['totalTaxamount'];
            $orderTaxIds = array_merge($orderTaxIds, $taxData['orderTaxIds']);
        }

        if ($addonIds !== []) {
            $addonDataType = $taxType === 'product_wise' ? AddOn::class : AddonCategory::class;

            foreach ($addonIds as $addon) {
                $addonDataId = (int) ($taxType === 'product_wise' ? ($addon['addon_id'] ?? 0) : ($addon['category_id'] ?? 0));
                $addonTaxIds = Taxable::query()
                    ->where('taxable_type', $addonDataType)
                    ->where('taxable_id', $addonDataId)
                    ->where('system_tax_setup_id', $systemTaxVat->id)
                    ->pluck('tax_id')
                    ->map(fn ($id) => (int) $id)
                    ->all();

                $addonTaxData = self::calculateTax(
                    systemTaxVat: $systemTaxVat,
                    amount: (float) ($addon['after_discount_final_price'] ?? 0),
                    taxIds: $addonTaxIds,
                    taxPayer: $taxPayer,
                    taxOn: 'basic',
                    quantity: (int) ($addon['quantity'] ?? 1),
                    storeId: $storeId,
                    storeData: $storeData,
                    orderId: $orderId,
                    countryCode: $countryCode,
                    dataId: $addonDataId,
                    dataType: $addonDataType,
                );

                $addonTaxData['addon_id'] = $addon['addon_id'] ?? null;
                $addonWiseData[] = $addonTaxData;
                $totalTaxAmount += (float) $addonTaxData['totalTaxamount'];
                $orderTaxIds = array_merge($orderTaxIds, $addonTaxData['orderTaxIds']);
            }
        }

        return [$productWiseData, $addonWiseData];
    }

    private static function emptyTaxResult(): array
    {
        return [
            'include' => null,
            'totalTaxPercent' => 0,
            'totalTaxamount' => 0.0,
            'taxType' => null,
            'productWiseData' => [],
            'additionalDatas' => [],
            'addonWiseData' => [],
            'orderTaxIds' => [],
        ];
    }
}
