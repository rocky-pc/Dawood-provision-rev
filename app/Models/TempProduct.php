<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class TempProduct extends Model
{
    use HasFactory;

    protected $table = 'temp_products';

    protected $fillable = [
        'name',
        'description',
        'image',
        'video',
        'video_link',
        'images',
        'store_id',
        'store_category_id',
        'module_id',
        'unit_id',
        'item_id',
        'category_id',
        'category_ids',
        'tag_ids',
        'slug',
        'variations',
        'food_variations',
        'add_ons',
        'attributes',
        'choice_options',
        'price',
        'tax',
        'tax_type',
        'discount',
        'discount_type',
        'veg',
        'recommended',
        'organic',
        'common_condition_id',
        'basic',
        'status',
        'stock',
        'maximum_cart_quantity',
        'note',
        'is_rejected',
        'available_time_ends',
        'available_time_starts',
        'is_halal',
        'brand_id',
        'is_prescription_required',
        'nutrition_ids',
        'allergy_ids',
        'generic_ids',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'tax' => 'float',
            'discount' => 'float',
            'veg' => 'boolean',
            'recommended' => 'boolean',
            'organic' => 'boolean',
            'basic' => 'boolean',
            'status' => 'boolean',
            'stock' => 'integer',
            'maximum_cart_quantity' => 'integer',
            'is_rejected' => 'boolean',
            'is_halal' => 'boolean',
            'brand_id' => 'boolean',
            'is_prescription_required' => 'boolean',
        ];
    }
}
