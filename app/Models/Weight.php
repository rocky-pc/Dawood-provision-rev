<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class Weight extends Model
{
    use HasFactory;

    protected $table = 'weights';

    protected $fillable = [
        'name',
        'from_weight',
        'to_weight',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'from_weight' => 'float',
            'to_weight' => 'float',
            'status' => 'boolean',
        ];
    }
}
