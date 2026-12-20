<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Bundle extends Model
{
    use HasFactory;

    protected $table = 'bundles';

    protected $fillable = [
        'store_id',
        'module_id',
        'name',
        'description',
        'image',
        'slug',
        'start_date',
        'end_date',
        'base_price',
        'discount_percentage',
        'discounted_price',
        'status',
        'created_by',
        'deleted_at',
    ];

    protected function casts(): array
    {
        return [
            'start_date' => 'datetime',
            'end_date' => 'datetime',
            'base_price' => 'float',
            'discount_percentage' => 'float',
            'discounted_price' => 'float',
            'status' => 'boolean',
            'deleted_at' => 'datetime',
        ];
    }
}
