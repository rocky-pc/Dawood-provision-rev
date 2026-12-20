<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DeliveryRule extends Model
{
    use HasFactory;

    public const METHOD_AREA = 'area_wise';

    public const METHOD_ZIP = 'zip_code_wise';

    public const METHOD_DISTANCE = 'distance_wise';

    public const METHOD_FIXED = 'fixed_amount';

    public const PRICING_METHODS = [
        self::METHOD_AREA,
        self::METHOD_ZIP,
        self::METHOD_DISTANCE,
        self::METHOD_FIXED,
    ];

    public const COVERAGE_METHODS = [
        self::METHOD_AREA,
        self::METHOD_ZIP,
    ];

    protected $table = 'delivery_rules';

    protected $fillable = [
        'zone_id',
        'module_id',
        'name',
        'minimum_delivery_charge',
        'pricing_method',
        'per_km_charge',
        'maximum_delivery_charge',
        'fixed_charge',
        'status',
        'weight_charge_status',
        'dimension_charge_status',
    ];

    protected function casts(): array
    {
        return [
            'zone_id' => 'integer',
            'module_id' => 'integer',
            'minimum_delivery_charge' => 'float',
            'per_km_charge' => 'float',
            'maximum_delivery_charge' => 'float',
            'fixed_charge' => 'float',
            'status' => 'boolean',
            'weight_charge_status' => 'boolean',
            'dimension_charge_status' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        static::saved(function (self $rule): void {
            if (! $rule->status) {
                return;
            }

            $moduleIds = $rule->relationLoaded('modules')
                ? $rule->modules->pluck('id')->all()
                : $rule->modules()->pluck('modules.id')->all();

            if (! $moduleIds && $rule->module_id) {
                $moduleIds = [$rule->module_id];
            }

            if (! $moduleIds) {
                return;
            }

            static::query()
                ->where('zone_id', $rule->zone_id)
                ->whereKeyNot($rule->getKey())
                ->where('status', 1)
                ->where(function (Builder $q) use ($moduleIds) {
                    $q->whereHas('modules', fn (Builder $m) => $m->whereIn('modules.id', $moduleIds))
                        ->orWhereIn('module_id', $moduleIds);
                })
                ->update(['status' => 0]);
        });
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id');
    }

    public function modules(): BelongsToMany
    {
        return $this->belongsToMany(Module::class, 'delivery_rule_module', 'delivery_rule_id', 'module_id')
            ->withTimestamps();
    }

    public function charges(): HasMany
    {
        return $this->hasMany(DeliveryRuleCharge::class, 'delivery_rule_id');
    }

    public function weightCharges(): HasMany
    {
        return $this->hasMany(DeliveryRuleWeightCharge::class, 'delivery_rule_id');
    }

    public function dimensionCharges(): HasMany
    {
        return $this->hasMany(DeliveryRuleDimensionCharge::class, 'delivery_rule_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1);
    }

    public function scopeForZoneModule(Builder $query, mixed $zoneId, mixed $moduleId): Builder
    {
        return $query->where('zone_id', (int) $zoneId)
            ->where(function (Builder $q) use ($moduleId) {
                $q->whereHas('modules', fn (Builder $m) => $m->where('modules.id', (int) $moduleId))
                    ->orWhere('module_id', (int) $moduleId);
            });
    }

    public function needsCoveragePick(): bool
    {
        return in_array($this->pricing_method, self::COVERAGE_METHODS, true);
    }
}
