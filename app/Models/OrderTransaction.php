<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class OrderTransaction extends Model
{
    use HasFactory;

    protected $table = 'order_transactions';

    protected $fillable = [
        'vendor_id',
        'delivery_man_id',
        'order_id',
        'order_amount',
        'store_amount',
        'admin_commission',
        'received_by',
        'status',
        'delivery_charge',
        'original_delivery_charge',
        'tax',
        'zone_id',
        'module_id',
        'parcel_catgory_id',
        'dm_tips',
        'delivery_fee_comission',
        'admin_expense',
        'store_expense',
        'discount_amount_by_store',
        'additional_charge',
        'extra_packaging_amount',
        'ref_bonus_amount',
        'commission_percentage',
        'is_subscribed',
        'pro_discount',
        'pro_delivery_discount',
        'delivery_type_charge',
        'surge_amount',
        'store_id',
    ];

    protected function casts(): array
    {
        return [
            'vendor_id' => 'integer',
            'delivery_man_id' => 'integer',
            'order_id' => 'integer',
            'zone_id' => 'integer',
            'module_id' => 'integer',
            'store_id' => 'integer',
            'order_amount' => 'float',
            'store_amount' => 'float',
            'admin_commission' => 'float',
            'delivery_charge' => 'float',
            'original_delivery_charge' => 'float',
            'tax' => 'float',
            'dm_tips' => 'float',
            'delivery_fee_comission' => 'float',
            'admin_expense' => 'float',
            'store_expense' => 'float',
            'discount_amount_by_store' => 'float',
            'additional_charge' => 'float',
            'extra_packaging_amount' => 'float',
            'ref_bonus_amount' => 'float',
            'commission_percentage' => 'float',
            'is_subscribed' => 'boolean',
            'pro_discount' => 'float',
            'pro_delivery_discount' => 'float',
            'delivery_type_charge' => 'float',
            'surge_amount' => 'float',
        ];
    }

    public function order(): BelongsTo
    {
        return $this->belongsTo(Order::class, 'order_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'store_id');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function delivery_man(): BelongsTo
    {
        return $this->belongsTo(DeliveryMan::class, 'delivery_man_id');
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function module(): BelongsTo
    {
        return $this->belongsTo(Module::class, 'module_id');
    }

    public function scopeForModule(Builder $query, mixed $moduleId): Builder
    {
        return $query->where('module_id', (int) $moduleId);
    }

    public function scopeForZone(Builder $query, mixed $zoneId): Builder
    {
        return $query->where('zone_id', (int) $zoneId);
    }

    public function scopeNotRefunded(Builder $query): Builder
    {
        return $query->where(function (Builder $q) {
            $q->whereNotIn('status', ['refunded_with_delivery_charge', 'refunded_without_delivery_charge'])
                ->orWhereNull('status');
        });
    }

    public function scopeRefunded(Builder $query): Builder
    {
        return $query->whereIn('status', ['refunded_with_delivery_charge', 'refunded_without_delivery_charge']);
    }
}
