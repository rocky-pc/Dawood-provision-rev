<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ErpApiToken extends Model
{
    use HasFactory;

    protected $table = 'erp_api_tokens';

    protected $fillable = [
        'name',
        'api_key',
        'api_secret',
        'webhook_url',
        'is_active',
        'last_used_at',
        'webhook_last_dispatched_at',
    ];

    protected $hidden = [
        'api_secret',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
            'last_used_at' => 'datetime',
            'webhook_last_dispatched_at' => 'datetime',
        ];
    }
}
