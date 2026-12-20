<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class StoreSubscription extends Model
{
    use HasFactory;

    protected $table = 'store_subscriptions';

    protected $fillable = [
        'package_id',
        'store_id',
        'expiry_date',
        'validity',
        'max_order',
        'max_product',
        'pos',
        'mobile_app',
        'chat',
        'review',
        'self_delivery',
        'status',
        'is_trial',
        'total_package_renewed',
        'renewed_at',
        'is_canceled',
        'canceled_by',
    ];

    protected function casts(): array
    {
        return [
            'expiry_date' => 'date',
            'validity' => 'integer',
            'pos' => 'boolean',
            'mobile_app' => 'boolean',
            'chat' => 'boolean',
            'review' => 'boolean',
            'self_delivery' => 'boolean',
            'status' => 'boolean',
            'is_trial' => 'boolean',
            'total_package_renewed' => 'integer',
            'renewed_at' => 'datetime',
            'is_canceled' => 'boolean',
        ];
    }
}
