<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class CashBack extends Model
{
    use HasFactory;

    protected $table = 'cash_backs';

    protected $fillable = [
        'title',
        'customer_id',
        'cashback_type',
        'same_user_limit',
        'total_used',
        'cashback_amount',
        'min_purchase',
        'max_discount',
        'start_date',
        'end_date',
        'status',
        'is_rental',
        'is_service',
    ];

    protected function casts(): array
    {
        return [
            'same_user_limit' => 'integer',
            'total_used' => 'integer',
            'cashback_amount' => 'float',
            'min_purchase' => 'float',
            'max_discount' => 'float',
            'start_date' => 'date',
            'end_date' => 'date',
            'status' => 'boolean',
            'is_rental' => 'boolean',
            'is_service' => 'boolean',
        ];
    }
}
