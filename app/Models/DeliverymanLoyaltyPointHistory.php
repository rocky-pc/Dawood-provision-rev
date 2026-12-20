<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class DeliverymanLoyaltyPointHistory extends Model
{
    use HasFactory;

    protected $table = 'deliveryman_loyalty_point_histories';

    protected $fillable = [
        'delivery_man_id',
        'transaction_id',
        'transaction_type',
        'point_conversion_type',
        'point',
        'converted_amount',
        'reference',
    ];

    protected function casts(): array
    {
        return [
            'point' => 'float',
            'converted_amount' => 'float',
        ];
    }
}
