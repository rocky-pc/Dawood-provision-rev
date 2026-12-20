<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ModuleZoneDeliveryOption extends Model
{
    use HasFactory;

    protected $table = 'module_zone_delivery_options';

    protected $fillable = [
        'module_id',
        'zone_id',
        'delivery_type',
        'extra_charge',
        'reduce_charge',
        'add_delivery_time',
        'reduce_delivery_time',
    ];

    protected function casts(): array
    {
        return [
            'extra_charge' => 'float',
            'reduce_charge' => 'float',
            'add_delivery_time' => 'integer',
            'reduce_delivery_time' => 'integer',
        ];
    }
}
