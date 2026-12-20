<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AdditionalDeliveryCharge extends Model
{
    use HasFactory;

    protected $table = 'additional_delivery_charges';

    protected $fillable = [
        'zone_id',
        'express_extra_charge',
        'express_reduce_delivery_time',
        'delay_reduce_charge',
        'delay_add_delivery_time',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'express_extra_charge' => 'float',
            'express_reduce_delivery_time' => 'integer',
            'delay_reduce_charge' => 'float',
            'delay_add_delivery_time' => 'integer',
            'status' => 'boolean',
        ];
    }
}
