<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Cart extends Model
{
    use HasFactory;

    protected $table = 'carts';

    protected $fillable = [
        'user_id',
        'module_id',
        'store_id',
        'item_id',
        'reel_id',
        'is_guest',
        'add_on_ids',
        'add_on_qtys',
        'item_type',
        'price',
        'quantity',
        'variation',
        'bogo_offer_id',
        'bogo_group_id',
        'is_free_item',
        'bundle_id',
        'bundle_group_id',
    ];

    protected function casts(): array
    {
        return [
            'is_guest' => 'boolean',
            'price' => 'float',
            'quantity' => 'integer',
            'is_free_item' => 'boolean',
        ];
    }
}
