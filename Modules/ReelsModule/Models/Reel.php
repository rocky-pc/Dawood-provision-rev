<?php

namespace Modules\ReelsModule\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Reel extends Model
{
    use HasFactory;

    protected $table = 'reels';

    protected $fillable = [
        'store_id',
        'module_id',
        'module_type',
        'description',
        'thumbnail',
        'video',
        'is_always_visible',
        'start_date',
        'end_date',
        'status',
        'total_views',
        'total_likes',
        'total_store_visits',
        'order_count',
        'total_sale_amount',
        'created_by_id',
        'created_by_type',
        'productable_type',
        'productable_id',
        'order_now_button',
    ];

    protected function casts(): array
    {
        return [
            'is_always_visible' => 'boolean',
            'start_date' => 'datetime',
            'end_date' => 'datetime',
            'status' => 'boolean',
            'total_views' => 'integer',
            'total_likes' => 'integer',
            'total_store_visits' => 'integer',
            'order_count' => 'integer',
            'total_sale_amount' => 'float',
            'order_now_button' => 'boolean',
        ];
    }
}
