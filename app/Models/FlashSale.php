<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class FlashSale extends Model
{
    use HasFactory;

    protected $table = 'flash_sales';

    protected $fillable = [
        'module_id',
        'title',
        'is_publish',
        'admin_discount_percentage',
        'vendor_discount_percentage',
        'start_date',
        'end_date',
    ];

    protected function casts(): array
    {
        return [
            'is_publish' => 'boolean',
            'admin_discount_percentage' => 'float',
            'vendor_discount_percentage' => 'float',
            'start_date' => 'datetime',
            'end_date' => 'datetime',
        ];
    }
}
