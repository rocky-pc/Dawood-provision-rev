<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Store extends Model
{
    use HasFactory;

    protected $table = 'stores';

    protected $fillable = [
        'name',
        'phone',
        'email',
        'logo',
        'latitude',
        'longitude',
        'address',
        'footer_text',
        'minimum_order',
        'comission',
        'schedule_order',
        'status',
        'vendor_id',
        'free_delivery',
        'rating',
        'cover_photo',
        'delivery',
        'take_away',
        'item_section',
        'tax',
        'zone_id',
        'reviews_section',
        'active',
        'off_day',
        'gst',
        'self_delivery_system',
        'pos_system',
        'minimum_shipping_charge',
        'delivery_time',
        'veg',
        'non_veg',
        'order_count',
        'total_order',
        'module_id',
        'order_place_to_schedule_interval',
        'featured',
        'per_km_shipping_charge',
        'prescription_order',
        'slug',
        'maximum_shipping_charge',
        'cutlery',
        'meta_title',
        'meta_description',
        'meta_image',
        'meta_data',
        'announcement',
        'announcement_message',
        'store_business_model',
        'package_id',
        'pickup_zone_id',
        'comment',
        'tin',
        'tin_expire_date',
        'tin_certificate_image',
        'area_id',
        'zip_code_id',
        'approval_status',
        'rejection_note',
        'denied_at',
        'approved_at',
        'follows_vendor_schedule',
        'paused_by_vendor',
        'suspended_for_cash',
    ];

    protected function casts(): array
    {
        return [
            'vendor_id' => 'integer',
            'zone_id' => 'integer',
            'module_id' => 'integer',
            'area_id' => 'integer',
            'zip_code_id' => 'integer',
            'package_id' => 'integer',
            'minimum_order' => 'float',
            'comission' => 'float',
            'schedule_order' => 'boolean',
            'status' => 'boolean',
            'free_delivery' => 'boolean',
            'delivery' => 'boolean',
            'take_away' => 'boolean',
            'item_section' => 'boolean',
            'tax' => 'float',
            'reviews_section' => 'boolean',
            'active' => 'boolean',
            'self_delivery_system' => 'boolean',
            'pos_system' => 'boolean',
            'minimum_shipping_charge' => 'float',
            'veg' => 'boolean',
            'non_veg' => 'boolean',
            'order_count' => 'integer',
            'total_order' => 'integer',
            'order_place_to_schedule_interval' => 'integer',
            'featured' => 'boolean',
            'per_km_shipping_charge' => 'float',
            'prescription_order' => 'boolean',
            'maximum_shipping_charge' => 'float',
            'cutlery' => 'boolean',
            'meta_data' => 'array',
            'announcement' => 'boolean',
            'tin_expire_date' => 'date',
            'denied_at' => 'datetime',
            'approved_at' => 'datetime',
            'follows_vendor_schedule' => 'boolean',
            'paused_by_vendor' => 'boolean',
            'suspended_for_cash' => 'boolean',
        ];
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id');
    }

    public function area(): BelongsTo
    {
        return $this->belongsTo(Area::class, 'area_id');
    }

    public function zipCode(): BelongsTo
    {
        return $this->belongsTo(ZipCode::class, 'zip_code_id');
    }

    public function wallet(): HasOne
    {
        return $this->hasOne(StoreWallet::class, 'vendor_id', 'vendor_id');
    }

    public function storeConfig(): HasOne
    {
        return $this->hasOne(StoreConfig::class, 'store_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(Item::class, 'store_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class, 'store_id');
    }

    public function deliverymen(): HasMany
    {
        return $this->hasMany(DeliveryMan::class, 'store_id');
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(StoreSchedule::class, 'store_id')->orderBy('opening_time');
    }

    public function storeCategories(): HasMany
    {
        return $this->hasMany(StoreCategory::class, 'store_id');
    }

    public function package(): BelongsTo
    {
        return $this->belongsTo(SubscriptionPackage::class, 'package_id');
    }

    public function subscriptions(): HasMany
    {
        return $this->hasMany(StoreSubscription::class, 'store_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1)->where('active', 1);
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('approval_status', 'approved');
    }

    public function scopeForModule(Builder $query, mixed $moduleId): Builder
    {
        return $query->where('module_id', (int) $moduleId);
    }

    public function scopeForZone(Builder $query, mixed $zoneId): Builder
    {
        return $query->where('zone_id', (int) $zoneId);
    }
}
