<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Item extends Model
{
    use HasFactory;

    protected $table = 'items';

    protected $fillable = [
        'name',
        'description',
        'short_description',
        'image',
        'video',
        'video_link',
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
        'available_time_starts',
        'available_time_ends',
        'veg',
        'status',
        'store_id',
        'store_category_id',
        'order_count',
        'avg_rating',
        'rating_count',
        'rating',
        'module_id',
        'stock',
        'unit_id',
        'images',
        'food_variations',
        'slug',
        'recommended',
        'new_tag',
        'organic',
        'maximum_cart_quantity',
        'is_approved',
        'is_halal',
        'top_category_id',
        'zone_id',
    ];

    protected function casts(): array
    {
        return [
            'category_id' => 'integer',
            'store_id' => 'integer',
            'store_category_id' => 'integer',
            'module_id' => 'integer',
            'unit_id' => 'integer',
            'top_category_id' => 'integer',
            'zone_id' => 'integer',
            'price' => 'float',
            'tax' => 'float',
            'discount' => 'float',
            'veg' => 'boolean',
            'status' => 'boolean',
            'order_count' => 'integer',
            'avg_rating' => 'float',
            'rating_count' => 'integer',
            'stock' => 'integer',
            'images' => 'array',
            'recommended' => 'boolean',
            'new_tag' => 'boolean',
            'organic' => 'boolean',
            'maximum_cart_quantity' => 'integer',
            'is_approved' => 'boolean',
            'is_halal' => 'boolean',
        ];
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'store_id');
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class, 'category_id');
    }

    public function storeCategory(): BelongsTo
    {
        return $this->belongsTo(StoreCategory::class, 'store_category_id');
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'unit_id');
    }

    public function orderDetails(): HasMany
    {
        return $this->hasMany(OrderDetail::class, 'item_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(Review::class, 'item_id');
    }

    public function ecommerceItemDetails(): HasOne
    {
        return $this->hasOne(EcommerceItemDetails::class, 'item_id');
    }

    public function pharmacyItemDetails(): HasOne
    {
        return $this->hasOne(PharmacyItemDetails::class, 'item_id');
    }

    public function tags(): BelongsToMany
    {
        return $this->belongsToMany(Tag::class, 'item_tag', 'item_id', 'tag_id');
    }

    public function nutritions(): BelongsToMany
    {
        return $this->belongsToMany(Nutrition::class, 'item_nutrition', 'item_id', 'nutrition_id');
    }

    public function allergies(): BelongsToMany
    {
        return $this->belongsToMany(Allergy::class, 'allergy_item', 'item_id', 'allergy_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1)->where('is_approved', 1);
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('is_approved', 1);
    }

    public function scopeForModule(Builder $query, mixed $moduleId): Builder
    {
        return $query->where('module_id', (int) $moduleId);
    }

    public function scopeForZone(Builder $query, mixed $zoneId): Builder
    {
        return $query->where('zone_id', (int) $zoneId);
    }

    public function scopeRecommended(Builder $query): Builder
    {
        return $query->where('recommended', 1);
    }
}
