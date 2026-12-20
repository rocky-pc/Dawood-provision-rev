<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FlashSaleItem extends Model
{
    use HasFactory;

    protected $table = 'flash_sale_items';

    protected $fillable = [
        'flash_sale_id',
        'item_id',
        'stock',
        'sold',
        'available_stock',
        'discount_type',
        'discount',
        'discount_amount',
        'price',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'stock' => 'integer',
            'sold' => 'integer',
            'available_stock' => 'integer',
            'discount' => 'float',
            'discount_amount' => 'float',
            'price' => 'float',
            'status' => 'boolean',
        ];
    }
}
