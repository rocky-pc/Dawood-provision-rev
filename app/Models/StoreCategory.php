<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class StoreCategory extends Model
{
    use HasFactory;

    protected $table = 'store_categories';

    protected $fillable = [
        'store_id',
        'module_id',
        'name',
        'slug',
        'image',
        'priority',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'priority' => 'integer',
            'status' => 'integer',
        ];
    }
}
