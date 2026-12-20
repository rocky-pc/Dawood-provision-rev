<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class SurgePrice extends Model
{
    use HasFactory;

    protected $table = 'surge_prices';

    protected $fillable = [
        'surge_price_name',
        'customer_note',
        'customer_note_status',
        'module_ids',
        'zone_id',
        'price',
        'price_type',
        'status',
        'is_permanent',
        'duration_type',
        'weekly_days',
        'custom_days',
        'custom_times',
        'start_date',
        'end_date',
        'start_time',
        'end_time',
    ];

    protected function casts(): array
    {
        return [
            'customer_note_status' => 'boolean',
            'module_ids' => 'array',
            'price' => 'float',
            'status' => 'boolean',
            'is_permanent' => 'boolean',
            'weekly_days' => 'array',
            'custom_days' => 'array',
            'custom_times' => 'array',
            'start_date' => 'date',
            'end_date' => 'date',
        ];
    }
}
