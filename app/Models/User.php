<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $table = 'users';

    protected $fillable = [
        'tenant_id',
        'sub_tenant_id',
        'f_name',
        'l_name',
        'phone',
        'email',
        'image',
        'is_phone_verified',
        'email_verified_at',
        'password',
        'remember_token',
        'interest',
        'user_context',
        'cm_firebase_token',
        'status',
        'pro_status',
        'order_count',
        'login_medium',
        'social_id',
        'zone_id',
        'wallet_balance',
        'loyalty_point',
        'ref_code',
        'current_language_key',
        'ref_by',
        'temp_token',
        'module_ids',
        'is_email_verified',
        'is_from_pos',
    ];

    protected $hidden = [
        'password',
        'remember_token',
    ];

    protected function casts(): array
    {
        return [
            'tenant_id' => 'integer',
            'sub_tenant_id' => 'integer',
            'zone_id' => 'integer',
            'is_phone_verified' => 'boolean',
            'email_verified_at' => 'datetime',
            'status' => 'boolean',
            'pro_status' => 'boolean',
            'order_count' => 'integer',
            'wallet_balance' => 'float',
            'loyalty_point' => 'float',
            'ref_by' => 'integer',
            'is_email_verified' => 'boolean',
            'is_from_pos' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function orders(): HasMany
    {
        return $this->hasMany(Order::class, 'user_id')->where('is_guest', 0);
    }

    public function addresses(): HasMany
    {
        return $this->hasMany(CustomerAddress::class, 'user_id');
    }

    public function walletTransactions(): HasMany
    {
        return $this->hasMany(WalletTransaction::class, 'user_id');
    }

    public function loyaltyPointTransactions(): HasMany
    {
        return $this->hasMany(LoyaltyPointTransaction::class, 'user_id');
    }

    public function wishlists(): HasMany
    {
        return $this->hasMany(Wishlist::class, 'user_id');
    }

    public function proCustomerSubscriptions(): HasMany
    {
        return $this->hasMany(ProCustomerSubscription::class, 'user_id');
    }

    public function activeProCustomerSubscription(): HasOne
    {
        return $this->hasOne(ProCustomerSubscription::class, 'user_id')
            ->where('status', 'active')
            ->latestOfMany();
    }

    public function proCustomerTransactions(): HasMany
    {
        return $this->hasMany(ProCustomerTransaction::class, 'user_id');
    }

    public function scopeOfStatus(Builder $query, mixed $status): Builder
    {
        return $query->where('status', $status);
    }

    public function scopeInZone(Builder $query, mixed $zoneId = null): Builder
    {
        if (is_numeric($zoneId)) {
            return $query->where('zone_id', (int) $zoneId);
        }

        return $query;
    }

    public function getFullNameAttribute(): string
    {
        return trim(($this->f_name ?? '') . ' ' . ($this->l_name ?? ''));
    }
}
