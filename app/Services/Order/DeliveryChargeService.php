<?php

namespace App\Services\Order;

use App\Models\AdditionalDeliveryCharge;
use App\Models\Area;
use App\Models\BusinessSetting;
use App\Models\Coupon;
use App\Models\DeliveryRule;
use App\Models\DeliveryRuleCharge;
use App\Models\DeliveryRuleDimensionCharge;
use App\Models\DeliveryRuleWeightCharge;
use App\Models\DMVehicle;
use App\Models\FreeDelivery;
use App\Models\ParcelCategory;
use App\Models\Store;
use App\Models\ZipCode;
use App\Services\Zone\SurgePriceService;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class DeliveryChargeService
{
    public const SOURCE_SELF_DELIVERY = 'self_delivery';

    public const SOURCE_DELIVERY_RULE = 'delivery_rule';

    public const SOURCE_MODULE_ZONE = 'module_zone';

    public const SOURCE_NONE = 'none';

    private const MI_PER_KM = 0.621371192;

    public function __construct(private readonly SurgePriceService $surgePriceService)
    {
    }

    /**
     * Canonical 9-step delivery fee pipeline:
     * 1. Resolve (zone_id, module_id) & distance_km
     * 2. Base rate (store self-delivery > active DeliveryRule > module_zone pivot)
     * 3-4. Parcel tiers (category + rule weight + rule dimension) & vehicle dispatch match
     * 5. Clamp to [minimum, maximum] (when not a flat rule & maximum > 0)
     * 6. + Surge (SurgePriceService::resolve at schedule_at; skipped for self-delivery)
     * 7. Free delivery override (Zone+Module FreeDelivery > Store free_delivery > FreeDelivery Coupon)
     * 8-9. Delivery type adjustment (Express +extra_charge even on free delivery; Slightly Delay -reduce_charge clamped to floor >= 0)
     */
    public function quote(array $params): array
    {
        $orderType = (string) ($params['order_type'] ?? 'delivery');
        $distanceKm = max(0.0, (float) ($params['distance_km'] ?? $params['distance'] ?? 0));
        $precision = max(0, (int) BusinessSetting::getValue('digit_after_decimal_point', 2));

        if ($orderType === 'take_away') {
            return $this->emptyQuote($distanceKm);
        }

        // Step 1: Resolve store, zone, module, and pivot
        $store = $params['store'] ?? null;
        if (! $store instanceof Store && ! empty($params['store_id'])) {
            $store = Store::query()->find((int) $params['store_id']);
        }

        $zoneId = isset($params['zone_id']) ? (int) $params['zone_id'] : ($store?->zone_id ? (int) $store->zone_id : null);
        $moduleId = isset($params['module_id']) ? (int) $params['module_id'] : ($store?->module_id ? (int) $store->module_id : null);

        $pivot = $params['module_zone_pivot'] ?? null;
        if ($pivot === null && $zoneId && $moduleId) {
            $pivot = DB::table('module_zone')
                ->where('zone_id', $zoneId)
                ->where('module_id', $moduleId)
                ->first();
        }

        $isSelfDelivery = $this->isSelfDelivery($store);

        // Step 2: Base charge source
        $rates = $this->resolveRates(
            $isSelfDelivery,
            $store,
            $zoneId,
            $moduleId,
            $pivot,
            $distanceKm,
            $params['area_id'] ?? null,
            $params['zip_code_id'] ?? null
        );

        // Step 3-4: Dispatch vehicle lookup & additive parcel tier charges
        $vehicleId = $rates['source'] === self::SOURCE_SELF_DELIVERY
            ? null
            : $this->matchDispatchVehicleId($distanceKm);

        $flat = $rates['flat'];
        $base = $this->chargeableBase($distanceKm, $rates['per_unit'], $rates['minimum'], $flat);

        if ($orderType === 'parcel') {
            $base += $this->parcelTierCharges($params, $rates['rule'] ?? null);
        }

        // Step 5: Clamp min/max (only when non-flat and maximum > 0)
        if ($flat === null) {
            $base = $this->clampToMaximum($base, $rates['minimum'], $rates['maximum']);
        }

        $preset = $params['preset_delivery_charge'] ?? null;
        $charge = $preset !== null ? max(0.0, (float) $preset) : $base;

        // Step 6: Surge (skipped for self-delivery)
        $surge = $this->surgePriceService->empty();
        $surgeAmount = 0.0;
        $originalSurgeAmount = 0.0;

        if ($rates['source'] !== self::SOURCE_SELF_DELIVERY) {
            $surge = is_array($params['surge'] ?? null)
                ? $params['surge']
                : $this->surgePriceService->resolve($zoneId, $moduleId, $params['schedule_at'] ?? null);

            $surgeAmount = $this->surgePriceService->surgeAmount($charge, $surge);
            $originalSurgeAmount = $this->surgePriceService->surgeAmount($base, $surge);
        }

        $chargeAfterSurge = $charge + $surgeAmount;
        $originalDeliveryCharge = $base + $originalSurgeAmount;

        // Step 7: Free delivery override
        $orderAmount = max(0.0, (float) ($params['order_amount'] ?? $params['eligible_order_amount'] ?? 0));
        $couponCode = isset($params['coupon_code']) ? trim((string) $params['coupon_code']) : null;
        $freeResult = $this->resolveFreeDelivery($chargeAfterSurge, $zoneId, $moduleId, $store, $orderAmount, $couponCode);

        $chargeAfterFree = $freeResult['fee'];
        $freeDeliveryBy = $freeResult['free_by'];
        $isFree = $freeResult['is_free'];

        // Step 8-9: Delivery Type (AdditionalDeliveryCharge: Express or Slightly Delay)
        $requestedDeliveryType = (string) ($params['delivery_type'] ?? 'standard');
        $appliedDeliveryType = 'standard';
        $deliveryTypeCharge = 0.0;
        $finalCharge = $chargeAfterFree;

        $hasPricing = $chargeAfterSurge > 0 || $isFree;
        if (! $isSelfDelivery && $hasPricing && in_array($requestedDeliveryType, ['express', 'slightly_delay'], true)) {
            $additional = $this->activeAdditionalCharge($zoneId, $moduleId);

            if ($additional) {
                if ($requestedDeliveryType === 'express' && (float) ($additional->express_extra_charge ?? 0) > 0) {
                    $appliedDeliveryType = 'express';
                    $deliveryTypeCharge = (float) $additional->express_extra_charge;
                    // Express surcharge is kept even when base delivery is free
                    $finalCharge = $chargeAfterFree + $deliveryTypeCharge;
                } elseif ($requestedDeliveryType === 'slightly_delay' && (float) ($additional->delay_reduce_charge ?? 0) > 0) {
                    $appliedDeliveryType = 'slightly_delay';
                    if ($isFree || $chargeAfterFree <= 0) {
                        $deliveryTypeCharge = 0.0;
                        $finalCharge = 0.0;
                    } else {
                        $floor = max(0.0, $this->deliveryFloor($zoneId, $moduleId, $pivot, $rates['rule'] ?? null) ?? 0.0);
                        $effectiveFloor = min($chargeAfterFree, $floor);
                        $maxReduction = max(0.0, $chargeAfterFree - $effectiveFloor);
                        $deliveryTypeCharge = min((float) $additional->delay_reduce_charge, $maxReduction);
                        $finalCharge = max(0.0, $chargeAfterFree - $deliveryTypeCharge);
                    }
                }
            }
        }

        return [
            'delivery_charge' => round(max(0.0, $finalCharge), $precision),
            'base_delivery_charge' => round($base, $precision),
            'charge_before_free' => round($chargeAfterSurge, $precision),
            'charge_after_free' => round($chargeAfterFree, $precision),
            'original_delivery_charge' => round($originalDeliveryCharge, $precision),
            'surge_amount' => round($surgeAmount, $precision),
            'surge' => $surge,
            'free_delivery_by' => $freeDeliveryBy,
            'is_free_delivery' => $isFree,
            'delivery_type' => $appliedDeliveryType,
            'delivery_type_charge' => round($deliveryTypeCharge, $precision),
            'vehicle_extra' => 0.0,
            'vehicle_id' => $vehicleId,
            'floor' => round($rates['minimum'], $precision),
            'distance_km' => $distanceKm,
            'pricing_source' => $rates['source'],
        ];
    }

    public function chargeableBase(float $distanceKm, float $perUnit, float $minimum, ?float $flat = null): float
    {
        if ($flat !== null) {
            return max($flat, $minimum);
        }

        $unit = (string) BusinessSetting::getValue('distance_unit', 'km');
        $chargeableDistance = $unit === 'mi'
            ? round($distanceKm * self::MI_PER_KM, 4)
            : $distanceKm;

        return max($chargeableDistance * $perUnit, $minimum);
    }

    public function deliveryFloor(?int $zoneId, ?int $moduleId, mixed $pivot = null, ?DeliveryRule $rule = null): ?float
    {
        if (! $rule && $zoneId && $moduleId) {
            $rule = DeliveryRule::query()->active()->forZoneModule($zoneId, $moduleId)->first();
        }

        if ($rule) {
            return (float) $rule->minimum_delivery_charge;
        }

        if ($pivot && $pivot->minimum_delivery_charge !== null) {
            return (float) $pivot->minimum_delivery_charge;
        }

        return null;
    }

    private function isSelfDelivery(?Store $store): bool
    {
        if (! $store) {
            return false;
        }

        $attrs = $store->getAttributes();
        if (array_key_exists('sub_self_delivery', $attrs)) {
            return (int) $attrs['sub_self_delivery'] === 1;
        }

        if ($store->store_business_model === 'subscription') {
            $activeSub = $store->subscriptions()
                ->where('status', 1)
                ->latest('id')
                ->first();

            return (bool) ($activeSub?->self_delivery && $store->self_delivery_system);
        }

        return (int) $store->self_delivery_system === 1;
    }

    private function resolveRates(
        bool $isSelfDelivery,
        ?Store $store,
        ?int $zoneId,
        ?int $moduleId,
        mixed $pivot,
        float $distanceKm,
        mixed $areaId,
        mixed $zipCodeId
    ): array {
        if ($isSelfDelivery && $store) {
            return [
                'per_unit' => (float) ($store->per_km_shipping_charge ?? 0),
                'minimum' => (float) ($store->minimum_shipping_charge ?? 0),
                'maximum' => (float) ($store->maximum_shipping_charge ?? 0),
                'flat' => null,
                'source' => self::SOURCE_SELF_DELIVERY,
                'rule' => null,
            ];
        }

        if ($zoneId && $moduleId) {
            $rule = DeliveryRule::query()->active()->forZoneModule($zoneId, $moduleId)->first();
            if ($rule) {
                return $this->deliveryRuleRates($rule, $zoneId, $areaId, $zipCodeId);
            }
        }

        if ($pivot) {
            if (($pivot->delivery_charge_type ?? 'distance') !== 'distance') {
                $fixed = (float) ($pivot->fixed_shipping_charge ?? 0);

                return [
                    'per_unit' => $fixed,
                    'minimum' => $fixed,
                    'maximum' => $fixed,
                    'flat' => $fixed,
                    'source' => self::SOURCE_MODULE_ZONE,
                    'rule' => null,
                ];
            }

            return [
                'per_unit' => (float) ($pivot->per_km_shipping_charge ?? 0),
                'minimum' => (float) ($pivot->minimum_shipping_charge ?? 0),
                'maximum' => (float) ($pivot->maximum_shipping_charge ?? 0),
                'flat' => null,
                'source' => self::SOURCE_MODULE_ZONE,
                'rule' => null,
            ];
        }

        return [
            'per_unit' => 0.0,
            'minimum' => 0.0,
            'maximum' => 0.0,
            'flat' => null,
            'source' => self::SOURCE_NONE,
            'rule' => null,
        ];
    }

    private function deliveryRuleRates(DeliveryRule $rule, int $zoneId, mixed $areaId, mixed $zipCodeId): array
    {
        $minimum = (float) $rule->minimum_delivery_charge;

        if ($rule->pricing_method === DeliveryRule::METHOD_DISTANCE) {
            return [
                'per_unit' => (float) ($rule->per_km_charge ?? 0),
                'minimum' => $minimum,
                'maximum' => (float) ($rule->maximum_delivery_charge ?? 0),
                'flat' => null,
                'source' => self::SOURCE_DELIVERY_RULE,
                'rule' => $rule,
            ];
        }

        $flatCharge = match ($rule->pricing_method) {
            DeliveryRule::METHOD_AREA => $this->areaRuleCharge($rule, $zoneId, $areaId),
            DeliveryRule::METHOD_ZIP => $this->zipRuleCharge($rule, $zoneId, $zipCodeId),
            default => (float) ($rule->fixed_charge ?? 0),
        };

        return [
            'per_unit' => 0.0,
            'minimum' => $minimum,
            'maximum' => 0.0,
            'flat' => max($flatCharge, $minimum),
            'source' => self::SOURCE_DELIVERY_RULE,
            'rule' => $rule,
        ];
    }

    private function areaRuleCharge(DeliveryRule $rule, int $zoneId, mixed $areaId): float
    {
        if (empty($areaId)) {
            return 0.0;
        }

        $validArea = Area::query()
            ->where('id', (int) $areaId)
            ->where('zone_id', $zoneId)
            ->where('status', 1)
            ->exists();

        if (! $validArea) {
            return 0.0;
        }

        return (float) (DeliveryRuleCharge::query()
            ->where('delivery_rule_id', $rule->id)
            ->where('area_id', (int) $areaId)
            ->value('charge') ?? 0);
    }

    private function zipRuleCharge(DeliveryRule $rule, int $zoneId, mixed $zipCodeId): float
    {
        if (empty($zipCodeId)) {
            return 0.0;
        }

        $validZip = ZipCode::query()
            ->where('id', (int) $zipCodeId)
            ->where('zone_id', $zoneId)
            ->where('status', 1)
            ->exists();

        if (! $validZip) {
            return 0.0;
        }

        return (float) (DeliveryRuleCharge::query()
            ->where('delivery_rule_id', $rule->id)
            ->where('zip_code_id', (int) $zipCodeId)
            ->value('charge') ?? 0);
    }

    private function parcelTierCharges(array $params, ?DeliveryRule $rule): float
    {
        $total = 0.0;

        if (! empty($params['parcel_category_id'])) {
            $total += (float) (ParcelCategory::query()
                ->where('id', (int) $params['parcel_category_id'])
                ->value('charge') ?? 0);
        }

        if (! $rule) {
            return $total;
        }

        if ($rule->weight_charge_status && ! empty($params['weight_id'])) {
            $total += (float) (DeliveryRuleWeightCharge::query()
                ->where('delivery_rule_id', $rule->id)
                ->where('weight_id', (int) $params['weight_id'])
                ->value('charge') ?? 0);
        }

        if ($rule->dimension_charge_status && ! empty($params['dimension_id'])) {
            $total += (float) (DeliveryRuleDimensionCharge::query()
                ->where('delivery_rule_id', $rule->id)
                ->where('dimension_id', (int) $params['dimension_id'])
                ->value('charge') ?? 0);
        }

        return $total;
    }

    private function clampToMaximum(float $charge, float $minimum, float $maximum): float
    {
        if ($maximum <= 0) {
            return $charge;
        }

        return max($minimum, min($charge, $maximum));
    }

    private function matchDispatchVehicleId(float $distanceKm): ?int
    {
        $unit = (string) BusinessSetting::getValue('distance_unit', 'km');
        $measured = $unit === 'mi'
            ? round($distanceKm * self::MI_PER_KM, 4)
            : $distanceKm;

        $vehicleId = DMVehicle::query()
            ->where('status', 1)
            ->where('is_delivery', 1)
            ->where('starting_coverage_area', '<=', $measured)
            ->where('maximum_coverage_area', '>=', $measured)
            ->orderBy('priority')
            ->orderBy('id')
            ->value('id');

        return $vehicleId ? (int) $vehicleId : null;
    }

    /**
     * @return array{fee:float,free_by:?string,is_free:bool}
     */
    private function resolveFreeDelivery(
        float $charge,
        ?int $zoneId,
        ?int $moduleId,
        ?Store $store,
        float $orderAmount,
        ?string $couponCode
    ): array {
        if ($charge <= 0) {
            return ['fee' => 0.0, 'free_by' => null, 'is_free' => false];
        }

        if ($zoneId && $moduleId) {
            $freeId = DB::table('free_delivery_module')
                ->where('module_id', $moduleId)
                ->pluck('free_delivery_id');

            if ($freeId->isNotEmpty()) {
                $setup = FreeDelivery::query()
                    ->where('zone_id', $zoneId)
                    ->where('status', 1)
                    ->whereIn('id', $freeId)
                    ->first();

                if ($setup && $this->freeDeliveryMatches($setup, $orderAmount)) {
                    return ['fee' => 0.0, 'free_by' => 'admin', 'is_free' => true];
                }
            }
        }

        if ($store && (int) $store->free_delivery === 1) {
            return ['fee' => 0.0, 'free_by' => 'vendor', 'is_free' => true];
        }

        if ($couponCode !== null && $couponCode !== '') {
            $today = Carbon::today()->toDateString();
            $coupon = Coupon::query()
                ->where('code', $couponCode)
                ->where('status', 1)
                ->where('coupon_type', 'free_delivery')
                ->where(fn ($q) => $q->whereNull('start_date')->orWhereDate('start_date', '<=', $today))
                ->where(fn ($q) => $q->whereNull('expire_date')->orWhereDate('expire_date', '>=', $today))
                ->first();

            if ($coupon && (float) ($coupon->min_purchase ?? 0) <= $orderAmount) {
                return ['fee' => 0.0, 'free_by' => 'coupon', 'is_free' => true];
            }
        }

        return ['fee' => $charge, 'free_by' => null, 'is_free' => false];
    }

    private function freeDeliveryMatches(FreeDelivery $setup, float $orderAmount): bool
    {
        if ($setup->type === 'all_store') {
            return true;
        }

        return $setup->minimum_order_amount === null || $orderAmount >= (float) $setup->minimum_order_amount;
    }

    private function activeAdditionalCharge(?int $zoneId, ?int $moduleId): ?AdditionalDeliveryCharge
    {
        if (! $zoneId || ! $moduleId) {
            return null;
        }

        $ids = DB::table('additional_delivery_charge_module')
            ->where('module_id', $moduleId)
            ->pluck('additional_delivery_charge_id');

        if ($ids->isEmpty()) {
            return null;
        }

        return AdditionalDeliveryCharge::query()
            ->where('zone_id', $zoneId)
            ->where('status', 1)
            ->whereIn('id', $ids)
            ->first();
    }

    private function emptyQuote(float $distanceKm): array
    {
        return [
            'delivery_charge' => 0.0,
            'base_delivery_charge' => 0.0,
            'charge_before_free' => 0.0,
            'charge_after_free' => 0.0,
            'original_delivery_charge' => 0.0,
            'surge_amount' => 0.0,
            'surge' => $this->surgePriceService->empty(),
            'free_delivery_by' => null,
            'is_free_delivery' => false,
            'delivery_type' => 'standard',
            'delivery_type_charge' => 0.0,
            'vehicle_extra' => 0.0,
            'vehicle_id' => null,
            'floor' => 0.0,
            'distance_km' => $distanceKm,
            'pricing_source' => self::SOURCE_NONE,
        ];
    }
}
