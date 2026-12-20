<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderDeliveryHistory extends Model
{
    use HasFactory;

    protected $table = 'order_delivery_histories';

    protected $fillable = [
        'order_id',
        'delivery_man_id',
        'start_time',
        'end_time',
        'start_location',
        'end_location',
    ];

    protected function casts(): array
    {
        return [
            'start_time' => 'datetime',
            'end_time' => 'datetime',
        ];
    }
}
