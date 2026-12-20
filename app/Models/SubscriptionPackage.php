<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SubscriptionPackage extends Model
{
    use HasFactory;

    protected $table = 'subscription_packages';

    protected $fillable = [
        'package_name',
        'price',
        'validity',
        'max_order',
        'max_product',
        'pos',
        'mobile_app',
        'chat',
        'review',
        'self_delivery',
        'status',
        'default',
        'colour',
        'text',
        'module_type',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'validity' => 'integer',
            'pos' => 'boolean',
            'mobile_app' => 'boolean',
            'chat' => 'boolean',
            'review' => 'boolean',
            'self_delivery' => 'boolean',
            'status' => 'boolean',
            'default' => 'boolean',
        ];
    }
}
