<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProCustomerTransaction extends Model
{
    use HasFactory;

    protected $table = 'pro_customer_transactions';

    protected $fillable = [
        'user_id',
        'subscription_id',
        'plan_id',
        'transaction_reference',
        'plan_name',
        'plan_type',
        'plan_price',
        'amount',
        'payment_method',
        'payment_status',
        'start_at',
        'end_at',
        'order_count',
        'paid_at',
    ];

    protected function casts(): array
    {
        return [
            'plan_price' => 'float',
            'amount' => 'float',
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'order_count' => 'integer',
            'paid_at' => 'datetime',
        ];
    }
}
