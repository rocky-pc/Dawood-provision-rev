<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BogoOfferItem extends Model
{
    use HasFactory;

    protected $table = 'bogo_offer_items';

    protected $fillable = [
        'bogo_offer_store_id',
        'item_id',
        'service_id',
        'type',
        'quantity',
        'item_name',
        'item_image',
        'price',
        'original_price',
        'variations',
        'add_on_ids',
        'add_on_qtys',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'integer',
            'price' => 'float',
            'original_price' => 'float',
            'variations' => 'array',
            'add_on_ids' => 'array',
            'add_on_qtys' => 'array',
        ];
    }
}
