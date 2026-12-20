<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Discount extends Model
{
    use HasFactory;

    protected $table = 'discounts';

    protected $fillable = [
        'start_date',
        'end_date',
        'start_time',
        'end_time',
        'min_purchase',
        'max_discount',
        'discount',
        'discount_type',
        'store_id',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'min_purchase' => 'float',
            'max_discount' => 'float',
            'discount' => 'float',
        ];
    }
}
