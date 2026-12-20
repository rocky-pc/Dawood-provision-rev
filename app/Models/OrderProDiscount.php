<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class OrderProDiscount extends Model
{
    use HasFactory;

    protected $table = 'order_pro_discounts';

    protected $fillable = [
        'order_id',
        'trip_id',
        'ride_request_id',
        'user_id',
        'subscription_id',
        'transaction_id',
        'plan_id',
        'benefit_type',
        'amount_saved',
        'discount_percentage',
        'max_discount_amount',
        'min_order_amount',
        'delivery_offer_type',
        'delivery_charge_discount_percentage',
        'delivery_fee_reduction_amount',
        'original_delivery_charge',
        'service_booking_id',
    ];

    protected function casts(): array
    {
        return [
            'amount_saved' => 'float',
            'discount_percentage' => 'float',
            'max_discount_amount' => 'float',
            'min_order_amount' => 'float',
            'delivery_charge_discount_percentage' => 'float',
            'delivery_fee_reduction_amount' => 'float',
            'original_delivery_charge' => 'float',
        ];
    }
}
