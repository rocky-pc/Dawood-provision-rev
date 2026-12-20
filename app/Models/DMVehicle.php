<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DMVehicle extends Model
{
    use HasFactory;

    protected $table = 'd_m_vehicles';

    protected $fillable = [
        'type',
        'starting_coverage_area',
        'maximum_coverage_area',
        'extra_charges',
        'status',
        'name',
        'description',
        'image',
        'map_icon',
        'is_delivery',
        'is_ride',
        'priority',
        'max_weight',
    ];

    protected function casts(): array
    {
        return [
            'starting_coverage_area' => 'float',
            'maximum_coverage_area' => 'float',
            'extra_charges' => 'float',
            'status' => 'boolean',
            'is_delivery' => 'boolean',
            'is_ride' => 'boolean',
            'priority' => 'integer',
            'max_weight' => 'float',
        ];
    }
}
