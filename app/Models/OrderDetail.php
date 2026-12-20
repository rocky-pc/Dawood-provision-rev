<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderDetail extends Model
{
    use HasFactory;

    protected $table = 'order_details';

    protected $fillable = [
        'item_id',
        'order_id',
        'price',
        'item_details',
        'variation',
        'add_ons',
        'discount_on_item',
        'discount_type',
        'quantity',
        'tax_amount',
        'variant',
        'item_campaign_id',
        'total_add_on_price',
        'category_id',
        'discount_on_product_by',
        'tax_status',
        'discount_percentage',
        'addon_discount',
        'bogo_offer_id',
        'bogo_group_id',
        'is_free_item',
        'bogo_free_value',
        'bundle_id',
        'bundle_group_id',
        'bundle_name',
        'prescription_offer_item_id',
    ];

    protected function casts(): array
    {
        return [
            'item_id' => 'integer',
            'order_id' => 'integer',
            'item_campaign_id' => 'integer',
            'category_id' => 'integer',
            'bogo_offer_id' => 'integer',
            'bundle_id' => 'integer',
            'prescription_offer_item_id' => 'integer',
            'price' => 'float',
            'discount_on_item' => 'float',
            'quantity' => 'integer',
            'tax_amount' => 'float',
            'total_add_on_price' => 'float',
            'discount_percentage' => 'float',
            'addon_discount' => 'float',
            'is_free_item' => 'boolean',
            'bogo_free_value' => 'float',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class, 'order_id');
    }

    public function item(): BelongsTo
    {
        return $this->belongsTo(Item::class, 'item_id');
    }

    public function campaign(): BelongsTo
    {
        return $this->belongsTo(ItemCampaign::class, 'item_campaign_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }
}
