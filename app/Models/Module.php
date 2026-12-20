<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Module extends Model
{
    use HasFactory;

    protected $table = 'modules';

    protected $fillable = [
        'module_name',
        'module_type',
        'thumbnail',
        'status',
        'stores_count',
        'icon',
        'theme_id',
        'description',
        'short_description',
        'all_zone_service',
        'slug',
    ];

    protected function casts(): array
    {
        return [
            'id' => 'integer',
            'status' => 'boolean',
            'stores_count' => 'integer',
            'theme_id' => 'integer',
            'all_zone_service' => 'boolean',
        ];
    }

    protected static function booted(): void
    {
        $forget = static function (): void {
            Zone::forgetCapabilityMemos();
        };

        static::saved($forget);
        static::deleted($forget);
    }

    public function stores(): HasMany
    {
        return $this->hasMany(Store::class, 'module_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(Item::class, 'module_id');
    }

    public function categories(): HasMany
    {
        return $this->hasMany(Category::class, 'module_id');
    }

    public function zones(): BelongsToMany
    {
        return $this->belongsToMany(Zone::class, 'module_zone', 'module_id', 'zone_id')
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

    public function zoneDeliveryOptions(): HasMany
    {
        return $this->hasMany(ModuleZoneDeliveryOption::class, 'module_id');
    }

    public function deliveryRules(): BelongsToMany
    {
        return $this->belongsToMany(DeliveryRule::class, 'delivery_rule_module', 'module_id', 'delivery_rule_id')
            ->withTimestamps();
    }

    public function etaConfigurations(): BelongsToMany
    {
        return $this->belongsToMany(EtaConfiguration::class, 'eta_configuration_module', 'module_id', 'eta_configuration_id')
            ->withTimestamps();
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1);
    }

    public function scopeParcel(Builder $query): Builder
    {
        return $query->where('module_type', 'parcel');
    }

    public function scopeNotParcel(Builder $query): Builder
    {
        return $query->where('module_type', '!=', 'parcel');
    }
}
