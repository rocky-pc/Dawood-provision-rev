<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProCustomerSubscription extends Model
{
    use HasFactory;

    protected $table = 'pro_customer_subscriptions';

    protected $fillable = [
        'user_id',
        'plan_id',
        'plan_name',
        'plan_type',
        'plan_price',
        'start_at',
        'end_at',
        'status',
        'auto_renew',
    ];

    protected function casts(): array
    {
        return [
            'plan_price' => 'float',
            'start_at' => 'datetime',
            'end_at' => 'datetime',
            'auto_renew' => 'boolean',
        ];
    }
}
