<?php

namespace App\Services\Order;

use App\Models\AdditionalDeliveryCharge;
use App\Models\BusinessSetting;
use App\Models\EtaConfiguration;
use App\Models\ModuleZoneDeliveryOption;
use App\Models\Order;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class EtaService
{
    public const FINISHED = [
        'delivered',
        'canceled',
        'failed',
        'refunded',
        'refund_requested',
        'refund_request_canceled',
    ];

    private const PROCESSED = ['processing', 'handover', 'picked_up'];

    private const OVERDUE_MINUTES = 5;

    private const HOUR = 60;

    private const DAY = 1440;

    /**
     * Compute ETA payload for an order, or null if take_away / finished / unconfigured.
     *
     * @return array{min:int,max:int,unit:string,text:string,overdue:bool,from:string,to:string,window:string,from_at:string,to_at:string,timezone:string,stage:string}|null
     */
    public function forOrder(Order $order): ?array
    {
        if (! in_array($order->order_type, ['delivery', 'parcel'], true) || in_array($order->order_status, self::FINISHED, true)) {
            return null;
        }

        $order->loadMissing(['module', 'store']);

        $frozen = is_array($order->eta_snapshot) && $order->eta_snapshot !== []
            ? $order->eta_snapshot
            : null;

        $config = $frozen
            ? $this->hydrate($frozen)
            : $this->activeConfig($order->zone_id, $order->module_id);

        if (! $config) {
            return null;
        }

        $processing = in_array($order->order_status, self::PROCESSED, true) && (int) $order->processing_time > 0;
        $isFood = $order->module?->module_type === 'food';

        // Non-food modules never add kitchen preparation time
        $head = $isFood
            ? ($processing ? (int) $order->processing_time : (int) ($config->preparation_buffer ?? 0))
            : 0;

        [$floor, $transit, $gap, $method] = $this->effectiveTimings($config, $order);

        $range = $this->range($order, $method, $floor, $transit, $gap, $head, $frozen);
        if (! $range) {
            return null;
        }

        return $this->present($order, $range[0], $range[1], $processing ? 'processing' : 'before_processing');
    }

    public function snapshotFor(Order $order): ?array
    {
        $order->loadMissing(['module', 'store']);

        $config = $this->activeConfig($order->zone_id, $order->module_id);
        if (! $config) {
            return null;
        }

        [$floor, $transit, $gap, $method] = $this->effectiveTimings($config, $order);

        return [
            'calculation_method' => $method,
            'minimum_delivery_time' => $floor,
            'preparation_buffer' => $order->module?->module_type === 'food' ? (int) ($config->preparation_buffer ?? 0) : 0,
            'transit_buffer' => $transit,
            'time_gap' => $gap,
            'store_delivery_time' => $order->store?->delivery_time,
            'saver_shift' => $this->saverShift($order),
        ];
    }

    /**
     * Parse store delivery_time such as "30-40 min", "2-3 hours", "3-5 days", or reversed "20-16 min".
     *
     * @return array{0:?int,1:?int}
     */
    public function parseDeliveryTime(?string $value): array
    {
        if (! $value || ! preg_match('/(\d+(?:\.\d+)?)\D+(\d+(?:\.\d+)?)/', $value, $matches)) {
            return [null, null];
        }

        $lower = strtolower($value);
        $factor = match (true) {
            str_contains($lower, 'day') => self::DAY,
            str_contains($lower, 'hour') => self::HOUR,
            default => 1,
        };

        $from = (int) round(((float) $matches[1]) * $factor);
        $to = (int) round(((float) $matches[2]) * $factor);

        return $from <= $to ? [$from, $to] : [$to, $from];
    }

    private function activeConfig(?int $zoneId, ?int $moduleId): ?EtaConfiguration
    {
        if (! $zoneId || ! $moduleId) {
            return null;
        }

        return EtaConfiguration::query()
            ->active()
            ->forZoneModule($zoneId, $moduleId)
            ->first();
    }

    /**
     * @return array{0:int,1:int,2:int,3:string}
     */
    private function effectiveTimings(EtaConfiguration $config, Order $order): array
    {
        $isParcel = $order->module?->module_type === 'parcel';

        if ($isParcel && $config->parcel_minimum_delivery_time !== null) {
            return [
                (int) $config->parcel_minimum_delivery_time,
                (int) ($config->parcel_transit_buffer ?? 0),
                (int) ($config->parcel_time_gap ?? EtaConfiguration::DEFAULT_TIME_GAP),
                EtaConfiguration::METHOD_DISTANCE,
            ];
        }

        return [
            (int) ($config->minimum_delivery_time ?? 0),
            (int) ($config->transit_buffer ?? 0),
            (int) ($config->time_gap ?? EtaConfiguration::DEFAULT_TIME_GAP),
            (string) ($config->calculation_method ?? EtaConfiguration::METHOD_DISTANCE),
        ];
    }

    /**
     * @return array{0:int,1:int}|null
     */
    private function range(Order $order, string $method, int $floor, int $transit, int $gap, int $head, ?array $frozen): ?array
    {
        if (in_array($method, [EtaConfiguration::METHOD_DISTANCE, 'distance'], true)) {
            $travelMinutes = is_numeric($order->delivery_duration)
                ? (int) ceil(((float) $order->delivery_duration) / 60)
                : 0;

            $subtotal = $travelMinutes + $head + $transit;
            // Apply minimum_delivery_time floor BEFORE widening by time_gap
            $min = max($this->saverAdjusted($order, $subtotal, $frozen), $floor);

            return [$min, $min + $gap];
        }

        [$storeMin, $storeMax] = $this->parseDeliveryTime(
            $frozen ? ($frozen['store_delivery_time'] ?? null) : $order->store?->delivery_time
        );

        if ($storeMin === null) {
            $fallback = $floor > 0 ? $floor : 30;
            $storeMin = $fallback;
            $storeMax = $fallback + ($gap > 0 ? $gap : 10);
            $head = 0;
            $transit = 0;
        }

        $min = max($this->saverAdjusted($order, $storeMin + $head + $transit, $frozen), $floor);
        $max = max($this->saverAdjusted($order, $storeMax + $head + $transit, $frozen), $min);

        return [$min, $max];
    }

    private function saverAdjusted(Order $order, int $minutes, ?array $frozen): int
    {
        $shift = $frozen !== null
            ? (int) ($frozen['saver_shift'] ?? 0)
            : $this->saverShift($order);

        return max(0, $minutes + $shift);
    }

    private function saverShift(Order $order): int
    {
        $type = (string) ($order->delivery_type ?? '');
        if ($type !== 'express' && $type !== 'slightly_delay') {
            return 0;
        }

        $store = $order->store;
        if ($store && ((int) ($store->getAttributes()['sub_self_delivery'] ?? $store->self_delivery_system ?? 0) === 1)) {
            return 0;
        }

        if ($order->zone_id && $order->module_id) {
            $additionalIds = DB::table('additional_delivery_charge_module')
                ->where('module_id', (int) $order->module_id)
                ->pluck('additional_delivery_charge_id');

            if ($additionalIds->isNotEmpty()) {
                $setup = AdditionalDeliveryCharge::query()
                    ->where('zone_id', (int) $order->zone_id)
                    ->where('status', 1)
                    ->whereIn('id', $additionalIds)
                    ->first();

                if ($setup) {
                    if ($type === 'express' && $setup->express_reduce_delivery_time !== null) {
                        return -(int) $setup->express_reduce_delivery_time;
                    }
                    if ($type === 'slightly_delay' && $setup->delay_add_delivery_time !== null) {
                        return (int) $setup->delay_add_delivery_time;
                    }
                }
            }

            $option = ModuleZoneDeliveryOption::query()
                ->where('zone_id', (int) $order->zone_id)
                ->where('module_id', (int) $order->module_id)
                ->where('delivery_type', $type)
                ->first();

            if ($option) {
                return $type === 'express'
                    ? -(int) ($option->reduce_delivery_time ?? 0)
                    : (int) ($option->add_delivery_time ?? 0);
            }
        }

        return 0;
    }

    private function hydrate(array $frozen): EtaConfiguration
    {
        $config = new EtaConfiguration();
        $config->calculation_method = $frozen['calculation_method'] ?? EtaConfiguration::METHOD_FIXED;
        $config->minimum_delivery_time = (int) ($frozen['minimum_delivery_time'] ?? 0);
        $config->preparation_buffer = (int) ($frozen['preparation_buffer'] ?? 0);
        $config->transit_buffer = (int) ($frozen['transit_buffer'] ?? 0);
        $config->time_gap = (int) ($frozen['time_gap'] ?? EtaConfiguration::DEFAULT_TIME_GAP);

        return $config;
    }

    private function present(Order $order, int $min, int $max, string $stage): array
    {
        $anchor = $this->anchor($order, $stage);
        $from = $anchor->copy()->addMinutes($min);
        $to = $anchor->copy()->addMinutes($max);

        $overdue = $to->isPast();
        if ($overdue) {
            $from = Carbon::now();
            $to = Carbon::now()->addMinutes(self::OVERDUE_MINUTES);
            $max = max($min, (int) round($anchor->diffInMinutes($to)));
        }

        $timeFormat = BusinessSetting::getValue('timeformat', '24') === '24' ? 'H:i' : 'h:i A';
        $fromLabel = $from->format($timeFormat);
        $toLabel = $to->format($timeFormat);

        return [
            'min' => $min,
            'max' => $max,
            'unit' => 'min',
            'text' => $min === $max ? "{$min} min" : "{$min} - {$max} min",
            'overdue' => $overdue,
            'from' => $fromLabel,
            'to' => $toLabel,
            'window' => $fromLabel === $toLabel ? $fromLabel : "{$fromLabel} - {$toLabel}",
            'from_at' => $from->toIso8601String(),
            'to_at' => $to->toIso8601String(),
            'timezone' => date_default_timezone_get(),
            'stage' => $stage,
        ];
    }

    private function anchor(Order $order, string $stage): Carbon
    {
        if ($order->scheduled && $order->schedule_at) {
            return Carbon::parse($order->schedule_at);
        }

        $value = $stage === 'processing'
            ? ($order->processing ?: $order->created_at)
            : $order->created_at;

        return $value ? Carbon::parse($value) : Carbon::now();
    }
}
