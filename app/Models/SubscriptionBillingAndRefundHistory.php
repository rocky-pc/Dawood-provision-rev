<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SubscriptionBillingAndRefundHistory extends Model
{
    use HasFactory;

    protected $table = 'subscription_billing_and_refund_histories';

    protected $fillable = [
        'store_id',
        'subscription_id',
        'package_id',
        'transaction_type',
        'amount',
        'is_success',
        'reference',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'float',
            'is_success' => 'boolean',
        ];
    }
}
