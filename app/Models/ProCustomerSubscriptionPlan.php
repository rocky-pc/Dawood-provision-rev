<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ProCustomerSubscriptionPlan extends Model
{
    use HasFactory;

    protected $table = 'pro_customer_subscription_plans';

    protected $fillable = [
        'plan_name',
        'plan_type',
        'price',
        'duration',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'duration' => 'integer',
            'status' => 'boolean',
        ];
    }
}
