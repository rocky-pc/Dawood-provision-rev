<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class Vendor extends Authenticatable
{
    use HasFactory, Notifiable;

    public const APPROVAL_PENDING = 'pending';

    public const APPROVAL_APPROVED = 'approved';

    public const APPROVAL_DENIED = 'denied';

    protected $table = 'vendors';

    protected $fillable = [
        'f_name',
        'l_name',
        'phone',
        'email',
        'email_verified_at',
        'password',
        'remember_token',
        'rejection_note',
        'image',
        'status',
        'firebase_token',
        'auth_token',
        'login_remember_token',
        'approval_status',
        'denied_at',
        'zone_id',
        'address',
        'latitude',
        'longitude',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'auth_token',
        'login_remember_token',
    ];

    protected function casts(): array
    {
        return [
            'zone_id' => 'integer',
            'email_verified_at' => 'datetime',
            'status' => 'boolean',
            'denied_at' => 'datetime',
            'password' => 'hashed',
        ];
    }

    public function zone(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function stores(): HasMany
    {
        return $this->hasMany(Store::class, 'vendor_id');
    }

    public function store(): HasOne
    {
        return $this->hasOne(Store::class, 'vendor_id');
    }

    public function wallet(): HasOne
    {
        return $this->hasOne(StoreWallet::class, 'vendor_id');
    }

    public function config(): HasOne
    {
        return $this->hasOne(VendorConfig::class, 'vendor_id');
    }

    public function employees(): HasMany
    {
        return $this->hasMany(VendorEmployee::class, 'vendor_id');
    }

    public function withdrawRequests(): HasMany
    {
        return $this->hasMany(WithdrawRequest::class, 'vendor_id');
    }

    public function orders(): HasManyThrough
    {
        return $this->hasManyThrough(Order::class, Store::class, 'vendor_id', 'store_id');
    }

    public function orderTransactions(): HasMany
    {
        return $this->hasMany(OrderTransaction::class, 'vendor_id');
    }

    public function disbursementMethod(): HasOne
    {
        return $this->hasOne(DisbursementWithdrawalMethod::class, 'vendor_id')->where('is_default', 1);
    }

    public function scopeOfStatus(Builder $query, mixed $status): Builder
    {
        return $query->where('status', $status);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where('status', 1);
    }

    public function scopeApproved(Builder $query): Builder
    {
        return $query->where('approval_status', self::APPROVAL_APPROVED);
    }

    public function getFullNameAttribute(): string
    {
        return trim(($this->f_name ?? '') . ' ' . ($this->l_name ?? ''));
    }
}
