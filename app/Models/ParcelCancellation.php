<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ParcelCancellation extends Model
{
    use HasFactory;

    protected $table = 'parcel_cancellations';

    protected $fillable = [
        'order_id',
        'reason',
        'cancel_by',
        'note',
        'return_otp',
        'return_fee',
        'return_fee_payment_status',
        'return_date',
        'dm_penalty_fee',
        'before_pickup',
        'set_return_date',
        'is_delivery_charge_refundable',
        'is_refunded',
        'refund_amount',
    ];

    protected function casts(): array
    {
        return [
            'return_fee' => 'float',
            'return_date' => 'datetime',
            'dm_penalty_fee' => 'float',
            'before_pickup' => 'boolean',
            'set_return_date' => 'boolean',
            'is_delivery_charge_refundable' => 'boolean',
            'is_refunded' => 'boolean',
            'refund_amount' => 'float',
        ];
    }
}
