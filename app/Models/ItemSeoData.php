<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ItemSeoData extends Model
{
    use HasFactory;

    protected $table = 'item_seo_data';

    protected $fillable = [
        'item_id',
        'temp_item_id',
        'title',
        'description',
        'image',
        'meta_data',
    ];

    protected function casts(): array
    {
        return [
            'meta_data' => 'array',
        ];
    }
}
