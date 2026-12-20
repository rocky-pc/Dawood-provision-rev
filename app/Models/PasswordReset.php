<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class PasswordReset extends Model
{
    use HasFactory;

    protected $table = 'password_resets';

    public $timestamps = false;

    protected $fillable = [
        'email',
        'token',
        'otp_hit_count',
        'is_blocked',
        'is_temp_blocked',
        'temp_block_time',
        'created_by',
        'phone',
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
