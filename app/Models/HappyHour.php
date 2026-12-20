<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class HappyHour extends Model
{
    use HasFactory;

    protected $table = 'happy_hours';

    protected $fillable = [
        'module_id',
        'title',
        'short_description',
        'discount',
        'min_order_amount',
        'is_permanent',
        'duration_type',
        'weekly_days',
        'custom_days',
        'custom_times',
        'start_date',
        'end_date',
        'start_time',
        'end_time',
        'cover_image',
        'icon',
        'slug',
        'status',
        'admin_id',
    ];

    protected function casts(): array
    {
        return [
            'discount' => 'float',
            'min_order_amount' => 'float',
            'is_permanent' => 'boolean',
            'weekly_days' => 'array',
            'custom_days' => 'array',
            'custom_times' => 'array',
            'start_date' => 'date',
            'end_date' => 'date',
            'status' => 'boolean',
        ];
    }
}
