<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Zone extends Model
{
    use HasFactory;

    protected $table = 'zones';

    /** @var array<int, int>|null */
    private static ?array $etaCapableMemo = null;

    /** @var array<int, int>|null */
    private static ?array $deliveryRuleMemo = null;

    protected $fillable = [
        'name',
        'coordinates',
        'status',
        'store_wise_topic',
        'customer_wise_topic',
        'deliveryman_wise_topic',
        'rider_wise_topic',
        'cash_on_delivery',
        'digital_payment',
        'increased_delivery_fee',
        'increased_delivery_fee_status',
        'increase_delivery_charge_message',
        'offline_payment',
        'display_name',
        'is_default',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'cash_on_delivery' => 'boolean',
            'digital_payment' => 'boolean',
            'increased_delivery_fee' => 'float',
            'increased_delivery_fee_status' => 'boolean',
            'offline_payment' => 'boolean',
            'is_default' => 'boolean',
        ];
    }

    public function modules(): BelongsToMany
    {
        return $this->belongsToMany(Module::class, 'module_zone', 'zone_id', 'module_id')
            ->withPivot([
                'per_km_shipping_charge',
                'minimum_shipping_charge',
                'maximum_shipping_charge',
                'maximum_cod_order_amount',
                'delivery_charge_type',
                'fixed_shipping_charge',
                'additional_delivery_option_status',
                'minimum_delivery_time',
                'minimum_delivery_charge',
                'status',
            ])
            ->using(ModuleZone::class);
    }

    public function areas(): HasMany
    {
        return $this->hasMany(Area::class, 'zone_id');
    }

    public function zipCodes(): HasMany
    {
        return $this->hasMany(ZipCode::class, 'zone_id');
    }

    public function stores(): HasMany
    {
        return $this->hasMany(Store::class, 'zone_id');
    }

    public function deliverymen(): HasMany
    {
        return $this->hasMany(DeliveryMan::class, 'zone_id');
    }

    public function deliveryRules(): HasMany
    {
        return $this->hasMany(DeliveryRule::class, 'zone_id');
    }

    public function etaConfigurations(): HasMany
    {
        return $this->hasMany(EtaConfiguration::class, 'zone_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class, 'zone_id');
    }

    public function moduleDeliveryOptions(): HasMany
    {
        return $this->hasMany(ModuleZoneDeliveryOption::class, 'zone_id');
    }

    public function surgePrices(): HasMany
    {
        return $this->hasMany(SurgePrice::class, 'zone_id');
    }

    public function freeDeliveries(): HasMany
    {
        return $this->hasMany(FreeDelivery::class, 'zone_id');
    }

    public function additionalDeliveryCharges(): HasMany
    {
        return $this->hasMany(AdditionalDeliveryCharge::class, 'zone_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1);
    }

    public static function forgetCapabilityMemos(): void
    {
        static::$etaCapableMemo = null;
        static::$deliveryRuleMemo = null;
    }

    /**
     * @return array<int, int>
     */
    private static function deliveryRuleModuleIds(): array
    {
        if (static::$deliveryRuleMemo !== null) {
            return static::$deliveryRuleMemo;
        }

        return static::$deliveryRuleMemo = Module::query()
            ->where('status', 1)
            ->get(['id', 'module_type'])
            ->filter(fn (Module $module) => (bool) config("module.{$module->module_type}.delivery_rule", false))
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    /**
     * @return array<int, int>
     */
    private static function etaCapableModuleIds(): array
    {
        if (static::$etaCapableMemo !== null) {
            return static::$etaCapableMemo;
        }

        return static::$etaCapableMemo = Module::query()
            ->where('status', 1)
            ->get(['id', 'module_type'])
            ->filter(fn (Module $module) => (bool) config("module.{$module->module_type}.eta", false))
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->values()
            ->all();
    }

    public function hasDeliveryChargeSetup(): bool
    {
        return $this->deliveryRules()->where('status', 1)->exists();
    }

    public function hasEtaSetup(): bool
    {
        return $this->etaConfigurations()->where('status', 1)->exists();
    }

    /**
     * @return array<int, int>
     */
    public function connectedModuleIds(): array
    {
        $ids = $this->relationLoaded('modules')
            ? $this->getRelation('modules')->pluck('id')
            : $this->modules()->pluck('modules.id');

        return $ids->map(fn ($id) => (int) $id)->unique()->values()->all();
    }

    /**
     * @return array<int, int>
     */
    public function ruledModuleIds(): array
    {
        return $this->deliveryRules()
            ->where('status', 1)
            ->with('modules:id')
            ->get()
            ->flatMap(function (DeliveryRule $rule) {
                $ids = $rule->modules->pluck('id')->all();
                if ($rule->module_id) {
                    $ids[] = $rule->module_id;
                }

                return $ids;
            })
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * @return array<int, int>
     */
    public function timedModuleIds(): array
    {
        return $this->etaConfigurations()
            ->where('status', 1)
            ->with('modules:id')
            ->get()
            ->flatMap(fn (EtaConfiguration $configuration) => $configuration->modules->pluck('id'))
            ->map(fn ($id) => (int) $id)
            ->unique()
            ->values()
            ->all();
    }

    /**
     * @return array<int, int>
     */
    public static function completeBetween(array $connectedModuleIds, array $ruledModuleIds, array $timedModuleIds): array
    {
        $needsRule = static::deliveryRuleModuleIds();
        $needsEta = static::etaCapableModuleIds();

        $complete = array_filter(
            array_map('intval', $connectedModuleIds),
            function (int $moduleId) use ($ruledModuleIds, $timedModuleIds, $needsRule, $needsEta): bool {
                if (in_array($moduleId, $needsRule, true) && ! in_array($moduleId, array_map('intval', $ruledModuleIds), true)) {
                    return false;
                }

                if (in_array($moduleId, $needsEta, true) && ! in_array($moduleId, array_map('intval', $timedModuleIds), true)) {
                    return false;
                }

                return true;
            }
        );

        sort($complete);

        return array_values(array_unique($complete));
    }

    /**
     * @return array<int, int>
     */
    public static function incompleteBetween(array $connectedModuleIds, array $ruledModuleIds, array $timedModuleIds): array
    {
        $incomplete = array_diff(
            array_map('intval', $connectedModuleIds),
            static::completeBetween($connectedModuleIds, $ruledModuleIds, $timedModuleIds)
        );

        sort($incomplete);

        return array_values($incomplete);
    }

    /**
     * @return array<int, string>
     */
    public static function gapsBetween(array $connectedModuleIds, array $ruledModuleIds, array $timedModuleIds): array
    {
        $connectedModuleIds = array_values(array_unique(array_map('intval', $connectedModuleIds)));
        $ruledModuleIds = array_values(array_unique(array_map('intval', $ruledModuleIds)));
        $timedModuleIds = array_values(array_unique(array_map('intval', $timedModuleIds)));

        if ($connectedModuleIds === []) {
            return ['module'];
        }

        if (static::completeBetween($connectedModuleIds, $ruledModuleIds, $timedModuleIds) !== []) {
            return [];
        }

        $needsRule = array_intersect($connectedModuleIds, static::deliveryRuleModuleIds());
        $missingRule = array_diff($needsRule, $ruledModuleIds) !== [];

        $needsEta = array_intersect($connectedModuleIds, static::etaCapableModuleIds());
        $missingEta = array_diff($needsEta, $timedModuleIds) !== [];

        if ($missingRule && $missingEta
            && array_intersect($connectedModuleIds, $ruledModuleIds) !== []
            && array_intersect($connectedModuleIds, $timedModuleIds) !== []) {
            return ['pairing'];
        }

        $gaps = [];

        if ($missingRule) {
            $gaps[] = 'delivery_rule';
        }

        if ($missingEta) {
            $gaps[] = 'eta';
        }

        return $gaps;
    }

    /**
     * @return array<int, string>
     */
    public function readinessGaps(): array
    {
        return static::gapsBetween($this->connectedModuleIds(), $this->ruledModuleIds(), $this->timedModuleIds());
    }

    /**
     * @return array<int, int>
     */
    public function completeModuleIds(): array
    {
        return static::completeBetween($this->connectedModuleIds(), $this->ruledModuleIds(), $this->timedModuleIds());
    }

    /**
     * @return array<int, int>
     */
    public function incompleteModuleIds(): array
    {
        return static::incompleteBetween($this->connectedModuleIds(), $this->ruledModuleIds(), $this->timedModuleIds());
    }

    public function isReadyToActivate(): bool
    {
        return $this->readinessGaps() === [];
    }

    /**
     * Portable point-in-polygon check supporting GeoJSON (Polygon / MultiPolygon / Feature),
     * WKT (POLYGON / MULTIPOLYGON), or raw JSON coordinate arrays.
     */
    public function containsPoint(float $lat, float $lng): bool
    {
        $polygons = $this->extractPolygons($this->coordinates);
        if ($polygons === []) {
            return false;
        }

        foreach ($polygons as $rings) {
            $exterior = $rings[0] ?? [];
            if (! $this->pointInRing($lat, $lng, $exterior)) {
                continue;
            }

            $inHole = false;
            $ringCount = count($rings);
            for ($h = 1; $h < $ringCount; $h++) {
                if ($this->pointInRing($lat, $lng, $rings[$h])) {
                    $inHole = true;
                    break;
                }
            }

            if (! $inHole) {
                return true;
            }
        }

        return false;
    }

    /**
     * @return array<int, array<int, array<int, array{lat: float, lng: float}>>>
     */
    private function extractPolygons(mixed $raw): array
    {
        if (empty($raw)) {
            return [];
        }

        if (is_object($raw)) {
            if (method_exists($raw, 'toArray')) {
                $raw = $raw->toArray();
            } elseif (method_exists($raw, 'getCoordinates')) {
                $raw = ['type' => 'Polygon', 'coordinates' => $raw->getCoordinates()];
            }
        }

        if (is_string($raw)) {
            $trimmed = trim($raw);
            if ($trimmed === '') {
                return [];
            }

            $decoded = json_decode($trimmed, true);
            if (json_last_error() === JSON_ERROR_NONE && is_array($decoded)) {
                $raw = $decoded;
            } else {
                return $this->parseWktPolygons($trimmed);
            }
        }

        if (! is_array($raw)) {
            return [];
        }

        if (($raw['type'] ?? null) === 'Feature' && isset($raw['geometry']) && is_array($raw['geometry'])) {
            $raw = $raw['geometry'];
        }

        $type = $raw['type'] ?? null;
        if ($type === 'Polygon' && isset($raw['coordinates']) && is_array($raw['coordinates'])) {
            return [$this->normalizeRings($raw['coordinates'], geoJsonOrder: true)];
        }

        if ($type === 'MultiPolygon' && isset($raw['coordinates']) && is_array($raw['coordinates'])) {
            $polys = [];
            foreach ($raw['coordinates'] as $polyRings) {
                if (is_array($polyRings)) {
                    $polys[] = $this->normalizeRings($polyRings, geoJsonOrder: true);
                }
            }

            return $polys;
        }

        // Fallback: array of points [[lng, lat], ...] or [['lat' => ..., 'lng' => ...], ...]
        if (isset($raw[0]) && is_array($raw[0])) {
            if (isset($raw[0][0]) && is_array($raw[0][0])) {
                return [$this->normalizeRings($raw, geoJsonOrder: true)];
            }

            return [[$this->normalizeRingPoints($raw, geoJsonOrder: true)]];
        }

        return [];
    }

    /**
     * @return array<int, array<int, array{lat: float, lng: float}>>
     */
    private function normalizeRings(array $rings, bool $geoJsonOrder): array
    {
        $normalized = [];
        foreach ($rings as $ring) {
            if (is_array($ring)) {
                $points = $this->normalizeRingPoints($ring, $geoJsonOrder);
                if ($points !== []) {
                    $normalized[] = $points;
                }
            }
        }

        return $normalized;
    }

    /**
     * @return array<int, array{lat: float, lng: float}>
     */
    private function normalizeRingPoints(array $ring, bool $geoJsonOrder): array
    {
        $points = [];
        foreach ($ring as $pt) {
            if (! is_array($pt)) {
                continue;
            }
            if (isset($pt['lat'], $pt['lng'])) {
                $points[] = ['lat' => (float) $pt['lat'], 'lng' => (float) $pt['lng']];
            } elseif (isset($pt['latitude'], $pt['longitude'])) {
                $points[] = ['lat' => (float) $pt['latitude'], 'lng' => (float) $pt['longitude']];
            } elseif (isset($pt[0], $pt[1])) {
                $a = (float) $pt[0];
                $b = (float) $pt[1];
                $points[] = $geoJsonOrder
                    ? ['lat' => $b, 'lng' => $a]
                    : ['lat' => $a, 'lng' => $b];
            }
        }

        return $points;
    }

    /**
     * @return array<int, array<int, array<int, array{lat: float, lng: float}>>>
     */
    private function parseWktPolygons(string $wkt): array
    {
        if (preg_match('/^MULTIPOLYGON\s*\(\(\((.+)\)\)\)$/i', $wkt, $m)) {
            $polyBlocks = preg_split('/\)\)\s*,\s*\(\(/', $m[1]) ?: [];
            $polys = [];
            foreach ($polyBlocks as $block) {
                $rings = $this->parseWktRings($block);
                if ($rings !== []) {
                    $polys[] = $rings;
                }
            }

            return $polys;
        }

        if (preg_match('/^POLYGON\s*\(\((.+)\)\)$/i', $wkt, $m)) {
            $rings = $this->parseWktRings($m[1]);

            return $rings !== [] ? [$rings] : [];
        }

        return [];
    }

    /**
     * @return array<int, array<int, array{lat: float, lng: float}>>
     */
    private function parseWktRings(string $ringsText): array
    {
        $ringParts = preg_split('/\)\s*,\s*\(/', $ringsText) ?: [];
        $rings = [];

        foreach ($ringParts as $part) {
            $points = [];
            foreach (explode(',', $part) as $pair) {
                $coords = preg_split('/\s+/', trim($pair)) ?: [];
                if (count($coords) >= 2 && is_numeric($coords[0]) && is_numeric($coords[1])) {
                    $points[] = ['lng' => (float) $coords[0], 'lat' => (float) $coords[1]];
                }
            }
            if ($points !== []) {
                $rings[] = $points;
            }
        }

        return $rings;
    }

    /**
     * @param  array<int, array{lat: float, lng: float}>  $ring
     */
    private function pointInRing(float $lat, float $lng, array $ring): bool
    {
        $count = count($ring);
        if ($count < 3) {
            return false;
        }

        $inside = false;
        for ($i = 0, $j = $count - 1; $i < $count; $j = $i++) {
            $xi = $ring[$i]['lng'];
            $yi = $ring[$i]['lat'];
            $xj = $ring[$j]['lng'];
            $yj = $ring[$j]['lat'];

            $dy = $yj - $yi;
            if ((($yi > $lat) !== ($yj > $lat)) && abs($dy) > 1e-12) {
                $xIntersect = (($xj - $xi) * ($lat - $yi)) / $dy + $xi;
                if ($lng < $xIntersect) {
                    $inside = ! $inside;
                }
            }
        }

        return $inside;
    }
}
