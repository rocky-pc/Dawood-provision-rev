<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliveryHistory extends Model
{
    use HasFactory;

    protected $table = 'delivery_histories';

    protected $fillable = [
        'order_id',
        'delivery_man_id',
        'time',
        'longitude',
        'driver_heading',
        'latitude',
        'location',
    ];

    protected function casts(): array
    {
        return [
            'time' => 'datetime',
            'driver_heading' => 'float',
        ];
    }
}
