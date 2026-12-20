<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AddOn extends Model
{
    use HasFactory;

    protected $table = 'add_ons';

    protected $fillable = [
        'name',
        'price',
        'store_id',
        'status',
        'addon_category_id',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'float',
            'status' => 'boolean',
        ];
    }
}
