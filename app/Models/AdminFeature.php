<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AdminFeature extends Model
{
    use HasFactory;

    protected $table = 'admin_features';

    protected $fillable = [
        'title',
        'sub_title',
        'image',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'status' => 'boolean',
        ];
    }
}
