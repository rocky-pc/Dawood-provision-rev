<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SmartBanner extends Model
{
    use HasFactory;

    protected $table = 'smart_banners';

    protected $fillable = [
        'zone_id',
        'module_id',
        'active_days',
        'start_date',
        'end_date',
        'start_time',
        'end_time',
        'position',
        'redirect_type',
        'redirect_target_id',
        'image',
        'status',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'date',
            'end_date' => 'date',
            'status' => 'boolean',
        ];
    }
}
