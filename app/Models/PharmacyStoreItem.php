<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PharmacyStoreItem extends Model
{
    use HasFactory;

    protected $table = 'pharmacy_store_items';

    protected $fillable = [
        'item_id',
        'store_id',
        'store_category_id',
        'price',
        'discount',
        'discount_type',
        'stock',
        'maximum_cart_quantity',
        'variations',
        'status',
        'recommended',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'discount' => 'float',
            'stock' => 'integer',
            'maximum_cart_quantity' => 'integer',
            'variations' => 'array',
            'status' => 'boolean',
            'recommended' => 'boolean',
        ];
    }
}
