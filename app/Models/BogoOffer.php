<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class BogoOffer extends Model
{
    use HasFactory;

    protected $table = 'bogo_offers';

    protected $fillable = [
        'module_id',
        'title',
        'description',
        'image',
        'buy_qty',
        'get_qty',
        'start_date',
        'end_date',
        'usage_limit_total',
        'usage_limit_per_customer',
        'total_uses',
        'order_types',
        'status',
        'slug',
        'admin_id',
    ];

    protected function casts(): array
    {
        return [
            'buy_qty' => 'integer',
            'get_qty' => 'integer',
            'start_date' => 'datetime',
            'end_date' => 'datetime',
            'usage_limit_total' => 'integer',
            'usage_limit_per_customer' => 'integer',
            'total_uses' => 'integer',
            'order_types' => 'array',
            'status' => 'boolean',
        ];
    }
}
