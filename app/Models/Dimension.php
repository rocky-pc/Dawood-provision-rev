<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Dimension extends Model
{
    use HasFactory;

    protected $table = 'dimensions';

    protected $fillable = [
        'name',
        'max_length',
        'max_width',
        'max_height',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'max_length' => 'float',
            'max_width' => 'float',
            'max_height' => 'float',
            'status' => 'boolean',
        ];
    }
}
