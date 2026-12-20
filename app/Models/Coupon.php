<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Coupon extends Model
{
    use HasFactory;

    protected $table = 'coupons';

    protected $fillable = [
        'title',
        'description',
        'code',
        'start_date',
        'expire_date',
        'min_purchase',
        'max_discount',
        'discount',
        'discount_type',
        'coupon_type',
        'limit',
        'status',
        'data',
        'total_uses',
        'module_id',
        'created_by',
        'customer_id',
        'slug',
        'store_id',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'expire_date' => 'date',
            'min_purchase' => 'float',
            'max_discount' => 'float',
            'discount' => 'float',
            'limit' => 'integer',
            'status' => 'boolean',
            'total_uses' => 'integer',
        ];
    }
}
