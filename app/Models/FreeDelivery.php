<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FreeDelivery extends Model
{
    use HasFactory;

    protected $table = 'free_deliveries';

    protected $fillable = [
        'zone_id',
        'type',
        'minimum_order_amount',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'minimum_order_amount' => 'float',
            'status' => 'boolean',
        ];
    }
}
