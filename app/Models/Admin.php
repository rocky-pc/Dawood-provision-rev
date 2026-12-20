<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class Admin extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $table = 'admins';

    protected $with = ['role'];

    protected $fillable = [
        'f_name',
        'l_name',
        'phone',
        'email',
        'image',
        'password',
        'remember_token',
        'role_id',
        'zone_id',
        'is_logged_in',
        'login_remember_token',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'login_remember_token',
    ];

    protected function casts(): array
    {
        return [
            'role_id' => 'integer',
            'zone_id' => 'integer',
            'is_logged_in' => 'boolean',
            'password' => 'hashed',
        ];
    }

    public function role(): BelongsTo
    {
        return $this->belongsTo(AdminRole::class, 'role_id');
    }

    public function zones(): BelongsTo
    {
        return $this->belongsTo(Zone::class, 'zone_id');
    }

    public function getZoneAttribute(): ?Zone
    {
        return $this->zones;
    }

    public function scopeZone(Builder $query, mixed $zoneId = null): Builder
    {
        if ($zoneId !== null && $zoneId !== '') {
            return $query->where('zone_id', (int) $zoneId);
        }

        if (auth('admin')?->user()?->zone_id) {
            return $query->where('zone_id', (int) auth('admin')->user()->zone_id);
        }

        return $query;
    }

    public function getFullNameAttribute(): string
    {
        return trim(($this->f_name ?? '') . ' ' . ($this->l_name ?? ''));
    }
}
