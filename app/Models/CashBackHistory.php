<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CashBackHistory extends Model
{
    use HasFactory;

    protected $table = 'cash_back_histories';

    protected $fillable = [
        'cash_back_id',
        'order_id',
        'user_id',
        'cashback_type',
        'calculated_amount',
        'cashback_amount',
        'min_purchase',
        'max_discount',
        'trip_id',
        'service_booking_id',
    ];

    protected function casts(): array
    {
        return [
            'calculated_amount' => 'float',
            'cashback_amount' => 'float',
            'min_purchase' => 'float',
            'max_discount' => 'float',
        ];
    }
}
