<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class DeliveryMan extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $table = 'delivery_men';

    protected $fillable = [
        'f_name',
        'l_name',
        'phone',
        'email',
        'identity_number',
        'identity_type',
        'identity_image',
        'image',
        'password',
        'auth_token',
        'fcm_token',
        'zone_id',
        'status',
        'active',
        'earning',
        'current_orders',
        'type',
        'store_id',
        'vendor_id',
        'application_status',
        'order_count',
        'assigned_order_count',
        'vehicle_id',
        'loyalty_point',
        'ref_code',
        'ref_by',
        'is_delivery',
        'is_ride',
        'area_id',
        'zip_code_id',
    ];

    protected $hidden = [
        'password',
        'auth_token',
    ];

    protected function casts(): array
    {
        return [
            'zone_id' => 'integer',
            'store_id' => 'integer',
            'vendor_id' => 'integer',
            'vehicle_id' => 'integer',
            'area_id' => 'integer',
            'zip_code_id' => 'integer',
            'status' => 'boolean',
            'active' => 'boolean',
            'earning' => 'boolean',
            'current_orders' => 'integer',
            'order_count' => 'integer',
            'assigned_order_count' => 'integer',
            'loyalty_point' => 'float',
            'ref_by' => 'integer',
            'is_delivery' => 'boolean',
            'is_ride' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function store(): BelongsTo
    {
        return $this->belongsTo(Store::class, 'store_id');
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class, 'vendor_id');
    }

    public function vehicle(): BelongsTo
    {
        return $this->belongsTo(DMVehicle::class, 'vehicle_id');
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
        return $this->hasOne(DeliveryManWallet::class, 'delivery_man_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class, 'delivery_man_id');
    }

    public function orderTransactions(): HasMany
    {
        return $this->hasMany(OrderTransaction::class, 'delivery_man_id');
    }

    public function reviews(): HasMany
    {
        return $this->hasMany(DMReview::class, 'delivery_man_id');
    }

    public function deliveryHistory(): HasMany
    {
        return $this->hasMany(DeliveryHistory::class, 'delivery_man_id');
    }

    public function lastLocation(): HasOne
    {
        return $this->hasOne(DeliveryHistory::class, 'delivery_man_id')->latestOfMany();
    }

    public function withdrawRequests(): HasMany
    {
        return $this->hasMany(WithdrawRequest::class, 'delivery_man_id');
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('active', 1)->where('application_status', 'approved');
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('application_status', 'approved');
    }

    public function scopeInZone(Builder $query, mixed $zoneId = null): Builder
    {
        if ($zoneId !== null && $zoneId !== '') {
            return $query->where('zone_id', (int) $zoneId);
        }

        return $query;
    }

    public function getFullNameAttribute(): string
    {
        return trim(($this->f_name ?? '') . ' ' . ($this->l_name ?? ''));
    }
}
