<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SubscriptionTransaction extends Model
{
    use HasFactory;

    protected $table = 'subscription_transactions';

    protected $fillable = [
        'package_id',
        'store_id',
        'store_subscription_id',
        'price',
        'previous_due',
        'validity',
        'payment_method',
        'payment_status',
        'reference',
        'paid_amount',
        'discount',
        'package_details',
        'created_by',
        'is_trial',
        'transaction_status',
        'plan_type',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'previous_due' => 'float',
            'validity' => 'integer',
            'paid_amount' => 'float',
            'discount' => 'integer',
            'is_trial' => 'boolean',
            'transaction_status' => 'boolean',
        ];
    }
}
