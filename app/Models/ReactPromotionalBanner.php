<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ReactPromotionalBanner extends Model
{
    use HasFactory;

    protected $table = 'react_promotional_banners';

    protected $fillable = [
        'title',
        'description',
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
