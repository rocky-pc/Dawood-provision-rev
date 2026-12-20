<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Brand extends Model
{
    use HasFactory;

    protected $table = 'brands';

    protected $fillable = [
        'name',
        'slug',
        'image',
        'status',
        'module_id',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
