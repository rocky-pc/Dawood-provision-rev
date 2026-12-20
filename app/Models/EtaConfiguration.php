<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;

class EtaConfiguration extends Model
{
    use HasFactory;

    public const METHOD_DISTANCE = 'distance_based';

    public const METHOD_FIXED = 'fixed_delivery_time';

    public const METHODS = [self::METHOD_DISTANCE, self::METHOD_FIXED];

    public const DEFAULT_TIME_GAP = 5;

    protected $table = 'eta_configurations';

    protected $fillable = [
        'name',
        'zone_id',
        'calculation_method',
        'minimum_delivery_time',
        'preparation_buffer',
        'transit_buffer',
        'time_gap',
        'status',
        'parcel_minimum_delivery_time',
        'parcel_transit_buffer',
        'parcel_time_gap',
    ];

    protected function casts(): array
    {
        return [
            'zone_id' => 'integer',
            'minimum_delivery_time' => 'integer',
            'preparation_buffer' => 'integer',
            'transit_buffer' => 'integer',
            'time_gap' => 'integer',
            'status' => 'boolean',
            'parcel_minimum_delivery_time' => 'integer',
            'parcel_transit_buffer' => 'integer',
            'parcel_time_gap' => 'integer',
        ];
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function modules(): BelongsToMany
    {
        return $this->belongsToMany(Module::class, 'eta_configuration_module', 'eta_configuration_id', 'module_id')
            ->withTimestamps();
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1);
    }

    public function scopeForZoneModule(Builder $query, mixed $zoneId, mixed $moduleId): Builder
    {
        return $query->where('zone_id', (int) $zoneId)
            ->whereHas('modules', fn (Builder $q) => $q->where('modules.id', (int) $moduleId));
    }

    public function usesTimeGap(): bool
    {
        return $this->calculation_method === self::METHOD_DISTANCE;
    }

    public function bufferMinutes(): int
    {
        return (int) $this->preparation_buffer + (int) $this->transit_buffer;
    }

    public function minimumEtaMinutes(): int
    {
        return max($this->bufferMinutes(), (int) $this->minimum_delivery_time);
    }

    public function maximumEtaMinutes(): ?int
    {
        return $this->usesTimeGap()
            ? $this->minimumEtaMinutes() + (int) ($this->time_gap ?? self::DEFAULT_TIME_GAP)
            : null;
    }
}
