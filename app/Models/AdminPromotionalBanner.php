<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class AdminPromotionalBanner extends Model
{
    use HasFactory;

    protected $table = 'admin_promotional_banners';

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
