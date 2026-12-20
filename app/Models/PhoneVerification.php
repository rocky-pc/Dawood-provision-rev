<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PhoneVerification extends Model
{
    use HasFactory;

    protected $table = 'phone_verifications';

    protected $fillable = [
        'phone',
        'token',
        'otp_hit_count',
        'is_blocked',
        'is_temp_blocked',
        'temp_block_time',
        'tenant_id',
        'sub_tenant_id',
    ];

    protected function casts(): array
    {
        return [
            'otp_hit_count' => 'integer',
            'is_blocked' => 'boolean',
            'is_temp_blocked' => 'boolean',
            'temp_block_time' => 'datetime',
        ];
    }
}
