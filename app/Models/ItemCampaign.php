<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ItemCampaign extends Model
{
    use HasFactory;

    protected $table = 'item_campaigns';

    protected $fillable = [
        'title',
        'image',
        'description',
        'status',
        'admin_id',
        'start_date',
        'end_date',
        'start_time',
        'end_time',
        'category_id',
        'category_ids',
        'variations',
        'add_ons',
        'attributes',
        'choice_options',
        'price',
        'tax',
        'tax_type',
        'discount',
        'discount_type',
        'store_id',
        'veg',
        'module_id',
        'stock',
        'unit_id',
        'food_variations',
        'slug',
        'maximum_cart_quantity',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
            'start_date' => 'date',
            'end_date' => 'date',
            'price' => 'float',
            'tax' => 'float',
            'discount' => 'float',
            'veg' => 'boolean',
            'stock' => 'integer',
            'maximum_cart_quantity' => 'integer',
        ];
    }
}
